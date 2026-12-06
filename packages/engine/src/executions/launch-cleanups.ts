import type { LaunchCleanup, ResolvedConfig, ReviewCatalogStorePort, TestCleanup } from "@open-qa-stack/domain";
import { cleanupStatement, CleanupTransaction, type AppliedCleanup, type CleanupStatement, type TableCounts } from "@open-qa-stack/tools";

/** A database the cleanups of a launch run in. */
export interface CleanupBase {
  /**
   * Counts the rows of every table.
   *
   * @returns How many rows each holds.
   * @throws Error when the database cannot be reached or refuses to count.
   */
  census(): Promise<TableCounts>;
  /**
   * Runs the statements in one transaction, kept only when every table holds the rows of the baseline.
   *
   * @param statements - The statements, in order.
   * @param baseline - The counts of before the tests ran.
   * @returns What they did, and whether it was kept.
   * @throws Error when the database cannot be reached or refuses a statement; nothing is kept then.
   */
  apply(statements: readonly CleanupStatement[], baseline: TableCounts): Promise<AppliedCleanup>;
}

/** What the cleanups of a launch are read and run with. */
export interface LaunchCleanupsOptions {
  /** The configuration in force: its PostgreSQL sources with `writes: "cleanup"` are those cleaned. */
  readonly config: ResolvedConfig;
  /** The environment of the process, which holds the connection string of each source. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Where the tests the designs wrote are kept, with their cleanups; `undefined` for a host that keeps none. */
  readonly reviews: ReviewCatalogStorePort | undefined;
  /** Reaches a database from its connection string; PostgreSQL itself when `undefined`. */
  readonly reach: ((connectionString: () => string) => CleanupBase) | undefined;
}

/** A database whose tests have cleanups, with the counts of before the run, or why it could not be counted. */
interface Cleaned {
  readonly base: CleanupBase;
  readonly tests: readonly { readonly path: string; readonly cleanup: TestCleanup }[];
  readonly baseline: TableCounts | { readonly error: string };
}

/**
 * The cleanups of the tests of a launch: the SQL each design kept to remove what its test writes, run once the tests ran.
 *
 * @remarks
 * Before the tests run, the rows of every table of each database a cleanup is kept for are counted. Once they ran,
 * the cleanups of the tests that ran run in one transaction per database, which is committed only when every table
 * holds again the rows it held before: a cleanup that takes rows no test wrote, or leaves some, and rows written
 * meanwhile by anything else, roll it back. No person approves it: the counts are the control. Each statement is read
 * again by `cleanupStatement` before it runs.
 */
export class LaunchCleanups {
  readonly #databases: ReadonlyMap<string, Cleaned>;

  private constructor(databases: ReadonlyMap<string, Cleaned>) {
    this.#databases = databases;
  }

  /**
   * Reads the cleanups kept, then counts the rows of each database they clean.
   *
   * @param options - The configuration, the environment, where the tests are kept, and how a database is reached.
   * @returns The cleanups, ready to run once the tests ran.
   */
  static async prepare({ config, env, reviews, reach }: LaunchCleanupsOptions): Promise<LaunchCleanups> {
    const connect = reach ?? ((connectionString: () => string) => new CleanupTransaction(connectionString));
    const proposals = (await reviews?.current()) ?? [];
    const databases = new Map<string, Cleaned>();
    for (const source of config.knowledge)
      if (source.type === "postgresql" && source.writes === "cleanup") {
        const tests = proposals.flatMap(({ path, cleanup }) => (cleanup?.source === source.id ? [{ path, cleanup }] : []));
        if (tests.length === 0) continue;
        const variable = source.connectionStringEnv;
        const base = connect(() => {
          const value = env[variable];
          if (value === undefined || value === "") throw new Error(`Environment variable ${variable} is not set.`);
          return value;
        });
        const baseline = await base.census().catch((failure: unknown) => ({ error: (failure as Error).message }));
        databases.set(source.id, { base, tests, baseline });
      }
    return new LaunchCleanups(databases);
  }

  /**
   * Runs the cleanups of the tests that ran, one transaction per database.
   *
   * @param ran - The paths of the tests that ran.
   * @returns What came of each database whose tests ran, under `cleanups`; nothing when none did.
   */
  async after(ran: readonly string[]): Promise<{ readonly cleanups?: readonly LaunchCleanup[] }> {
    const cleanups: LaunchCleanup[] = [];
    for (const [source, { base, tests, baseline }] of this.#databases) {
      const run = tests.filter(({ path }) => ran.includes(path));
      if (run.length === 0) continue;
      const paths = run.map(({ path }) => path);
      cleanups.push({ source, tests: paths, ...(await applied(base, run, baseline)) });
    }
    return cleanups.length === 0 ? {} : { cleanups };
  }
}

/** What came of the cleanups of some tests in one database. */
async function applied(
  base: CleanupBase,
  tests: readonly { readonly cleanup: TestCleanup }[],
  baseline: Cleaned["baseline"],
): Promise<Omit<LaunchCleanup, "source" | "tests">> {
  if ("error" in baseline) return { committed: false, reason: `The rows could not be counted before the tests ran: ${String(baseline.error)}` };
  const read = tests.flatMap(({ cleanup }) => cleanup.statements).map(cleanupStatement);
  const refused = read.find((statement) => "error" in statement);
  if (refused !== undefined) return { committed: false, reason: (refused as { error: string }).error };
  try {
    const { committed, rows, drift } = await base.apply(read as CleanupStatement[], baseline as TableCounts);
    return { committed, rows: rows.reduce((sum, count) => sum + count, 0), ...(drift.length === 0 ? {} : { drift }) };
  } catch (failure) {
    return { committed: false, reason: (failure as Error).message };
  }
}
