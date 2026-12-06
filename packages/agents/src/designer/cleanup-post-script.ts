import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { promisify } from "node:util";
import { DATABASE_CLEANUP, DATABASE_CLEANUP_FILE, DATABASE_CLEANUP_PACKAGES } from "@open-qa-stack/domain";
import type { ProposedCleanup } from "./design-state.ts";

/** The function of the file of the test repository that runs the cleanup of a test. */
const CALL = "cleanDatabase(";
/** A step of the cleanup as a test writes it: its statement as a text between double quotes, and its most rows. */
const STEP = /\{\s*sql:\s*("(?:[^"\\]|\\.)*"),\s*rows:\s*(\d+)\s*,?\s*\}/g;

const run = promisify(execFile);

/**
 * Installs packages in a test repository with npm, as development dependencies at exact versions: its manifest and
 * its lockfile name them, and its `node_modules` holds them.
 *
 * @param root - Absolute path of the test repository.
 * @returns What installs the packages given.
 */
export function npmInstall(root: string): (packages: readonly string[]) => Promise<void> {
  return async (packages) => {
    await run("npm", ["install", "--save-dev", "--save-exact", "--no-audit", "--no-fund", "--no-update-notifier", ...packages], { cwd: root });
  };
}

/** The files of the test repository a design writes beside its tests, put back as they were unless it commits them. */
export interface SupportFiles {
  write(path: string, content: string): Promise<void>;
  /** Keeps a file as it is now, to put it back, before a command changes it. */
  remember(path: string): Promise<void>;
}

/**
 * The post-script a test runs at its end to remove, with SQL, what it wrote in a database: the last resort, once the
 * harness tried the statements in a transaction rolled back and they undid what the test wrote.
 *
 * @remarks
 * The test runs it with Playwright alone, `test.afterAll`, through the file `database-cleanup.ts` of the test
 * repository, which needs `pg`: both are added to the repository the first time a test needs them. The statements a
 * test runs are those of the trial kept, each with the most rows it may touch, so that a test never runs SQL that was
 * not tried; the file rolls back a cleanup that touches more.
 */
export class CleanupPostScript {
  private readonly root: string;
  private readonly files: SupportFiles;
  private readonly install: (packages: readonly string[]) => Promise<void>;

  /**
   * @param root - Absolute path of the test repository.
   * @param files - Where the file of the cleanups is written, and the manifests kept before the packages are installed.
   * @param install - Installs packages in the test repository as development dependencies, at exact versions.
   */
  public constructor(root: string, files: SupportFiles, install: (packages: readonly string[]) => Promise<void>) {
    this.root = root;
    this.files = files;
    this.install = install;
  }

  /**
   * Writes the file of the cleanups in the test repository, and installs what it needs when the repository has not.
   *
   * @returns Why it could not; `undefined` once ready.
   */
  public async ready(): Promise<string | undefined> {
    await this.files.write(DATABASE_CLEANUP_FILE, DATABASE_CLEANUP);
    const manifest = await readFile(join(this.root, "package.json"), "utf8").catch(() => "{}");
    const { dependencies = {}, devDependencies = {} } = JSON.parse(manifest) as Record<string, Record<string, string> | undefined>;
    if ("pg" in dependencies || "pg" in devDependencies) return undefined;
    await this.files.remember("package.json");
    await this.files.remember("package-lock.json");
    return this.install(DATABASE_CLEANUP_PACKAGES).then(
      () => undefined,
      (failure: unknown) => `The packages of the cleanup could not be installed in the test repository: ${(failure as Error).message}`,
    );
  }

  /**
   * The post-script a test runs at its end, as its file writes it.
   *
   * @param path - The path of the test, relative to the root of the repository.
   * @param cleanup - The cleanup kept for its scenario.
   * @returns Its text.
   */
  public static text(path: string, cleanup: ProposedCleanup): string {
    const from = posix.relative(posix.dirname(path), DATABASE_CLEANUP_FILE);
    return [
      `import { cleanDatabase } from "${from.startsWith(".") ? from : `./${from}`}";`,
      "",
      "test.afterAll(async () => {",
      `  await cleanDatabase(${JSON.stringify(cleanup.variable)}, [`,
      ...cleanup.trial.statements.map((statement) => `    { sql: ${JSON.stringify(statement.sql)}, rows: ${statement.rows} },`),
      "  ]);",
      "});",
    ].join("\n");
  }

  /**
   * What is wrong with the cleanup a test runs: SQL that no trial kept, more rows than its trial touched, or a step
   * written otherwise than the harness gives it.
   *
   * @param content - The text of the test.
   * @param cleanup - The cleanup kept for its scenario; `undefined` when it kept none.
   * @returns A sentence for each problem; none for a test that runs no cleanup, or the one kept.
   */
  public static errors(content: string, cleanup: ProposedCleanup | undefined): string[] {
    if (!content.includes(CALL)) return [];
    if (cleanup === undefined)
      return ["it runs SQL in a database with cleanDatabase, and no trial of try_cleanup kept its statements. Try them first, or remove the call."];
    const steps = [...content.matchAll(STEP)];
    if (steps.length === 0 || steps.length !== content.split("sql:").length - 1 || !content.includes(`${CALL}${JSON.stringify(cleanup.variable)}`))
      return [`its cleanup is not written as the harness gives it. Write it as follows:\n${CleanupPostScript.text("", cleanup)}`];
    return steps.flatMap(([, literal, rows]) => {
      const sql = JSON.parse(literal!) as string;
      const tried = cleanup.trial.statements.find((statement) => statement.sql === sql);
      if (tried === undefined) return [`its cleanup runs ${sql}, which no trial of try_cleanup kept.`];
      return Number(rows) > tried.rows ? [`its cleanup lets ${sql} touch ${rows} rows, more than the ${tried.rows} of its trial.`] : [];
    });
  }

  /**
   * Whether a test runs every statement of the cleanup kept.
   *
   * @param content - The text of the test.
   * @param cleanup - The cleanup kept for its scenario.
   * @returns Whether it does.
   */
  public static runs(content: string, cleanup: ProposedCleanup): boolean {
    const written = [...content.matchAll(STEP)].map(([, literal]) => JSON.parse(literal!) as string);
    return cleanup.statements.every((statement) => written.includes(statement));
  }
}
