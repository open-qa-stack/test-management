import type { ToolDefinition } from "@open-qa-stack/domain";
import { cleanupStatement, MAX_CLEANUP_STATEMENTS, type CleanupStatement, type CleanupTrial, type TableCounts } from "@open-qa-stack/tools";
import type { Journal } from "../common/journal.ts";
import type { ProposedCleanup } from "./design-state.ts";

/** Name of the tool that tries the SQL that removes what a test created. */
export const CLEANUP_TOOL = "try_cleanup";
/** Name of the tool the designer closes a scenario with, which takes the cleanup tried last. */
const PROPOSE = "propose_test";

/** A database a cleanup may be tried on. */
export interface CleanupDatabase {
  /**
   * Counts the rows of every table.
   *
   * @returns How many rows each holds.
   * @throws Error when the database cannot be reached or refuses to count.
   */
  census(): Promise<TableCounts>;
  /**
   * Runs the statements in a transaction, says what they did, compares every table with the baseline, and rolls back.
   *
   * @param statements - The statements, in order.
   * @param baseline - The counts of before the test ran; none when absent.
   * @returns What they did.
   * @throws Error when the database cannot be reached or refuses a statement.
   */
  trial(statements: readonly CleanupStatement[], baseline?: TableCounts): Promise<CleanupTrial>;
}

/**
 * The trials of the SQL that removes what the tests of a design create, in the databases the configuration lets the
 * agents clean, `writes: "cleanup"`.
 *
 * @remarks
 * Before the first run of a test that writes, the harness counts the rows of every table of each such database. The
 * agent then tries its cleanup with `try_cleanup`: each statement is read by `cleanupStatement` first, then all run in
 * a transaction rolled back, which tells which rows each touched, which tables lost or gained rows, cascades included,
 * and which tables do not hold the rows they held before the test ran. Nothing is kept. The last trial of a scenario
 * that touched rows and put every table back is what `propose_test` with `cleanup` keeps with its test.
 */
export class CleanupTrials {
  private readonly databases: ReadonlyMap<string, CleanupDatabase>;
  private readonly journal: Journal;
  private readonly now: () => Date;
  /** The last trial that touched rows, by scenario. */
  private readonly tried = new Map<string, ProposedCleanup>();
  /** The counts of before the first run of each scenario, by scenario then source; `undefined` when they failed. */
  private readonly baselines = new Map<string, Map<string, TableCounts | undefined>>();

  /**
   * @param databases - The databases a cleanup may be tried on, by the identifier of their source.
   * @param journal - Where each trial is written.
   * @param now - The clock of the dates.
   */
  public constructor(databases: ReadonlyMap<string, CleanupDatabase>, journal: Journal, now: () => Date) {
    this.databases = databases;
    this.journal = journal;
    this.now = now;
  }

  /** Whether a cleanup may be tried on some database. */
  public get offered(): boolean {
    return this.databases.size > 0;
  }

  /**
   * The cleanup a scenario last tried that touched rows.
   *
   * @param scenario - The identifier of the scenario.
   * @returns It; `undefined` when it tried none.
   */
  public last(scenario: string): ProposedCleanup | undefined {
    return this.tried.get(scenario);
  }

  /**
   * Counts the rows of every table of each database, before the first run of the test of a scenario; once only.
   *
   * @param scenario - The identifier of the scenario.
   */
  public async before(scenario: string): Promise<void> {
    if (this.baselines.has(scenario)) return;
    const counted = new Map<string, TableCounts | undefined>();
    this.baselines.set(scenario, counted);
    for (const [source, database] of this.databases) {
      try {
        counted.set(source, await database.census());
      } catch (failure) {
        counted.set(source, undefined);
        this.journal.record("error", `The rows of ${source} could not be counted before the scenario ${scenario} ran: ${(failure as Error).message}`);
      }
    }
  }

  /**
   * The tool that tries a cleanup for the scenario open.
   *
   * @param open - Gives the identifier of the scenario open; `undefined` when none is.
   * @returns The tool.
   */
  public tool(open: () => string | undefined): ToolDefinition {
    const sources = [...this.databases.keys()];
    return {
      name: CLEANUP_TOOL,
      description: `Tries the SQL that removes what the test of the scenario creates in a database, or puts back what it changes, and keeps nothing: the statements run in a transaction that is rolled back, and the result tells which rows each touched and which tables lost or gained rows, cascades included. Each statement is one DELETE FROM or UPDATE of one table, with a WHERE kept to values the scenario made up, such as the name it typed. Run the test first, so that its rows are there: the harness counted the rows of every table before its first run, and tells which tables the cleanup does not put back. Once a trial touches only what the test created and puts every table back, call ${PROPOSE} with cleanup.`,
      parameters: {
        type: "object",
        properties: {
          source: { type: "string", enum: sources, description: "The database, by the identifier of its source." },
          statements: {
            type: "array",
            minItems: 1,
            maxItems: MAX_CLEANUP_STATEMENTS,
            items: { type: "string", minLength: 1 },
            description: "The statements, in the order they run, each without a semicolon.",
          },
        },
        required: ["source", "statements"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const { source, statements } = args as { source: string; statements: string[] };
        const scenario = open();
        if (scenario === undefined) return { error: "No scenario is open: a cleanup is tried for the test of the scenario being written." };
        const database = this.databases.get(source);
        if (database === undefined) return { error: `The database ${source} may not be cleaned: give one of ${sources.join(", ")}.` };
        const read = statements.map(cleanupStatement);
        const refused = read.flatMap((statement, k) => ("error" in statement ? [`Statement ${k + 1}: ${statement.error}`] : []));
        if (refused.length > 0) return { error: refused.join("\n") };
        try {
          const baseline = this.baselines.get(scenario)?.get(source);
          const trial = await database.trial(read as CleanupStatement[], baseline);
          return this.told(scenario, source, trial);
        } catch (failure) {
          return { error: `${(failure as Error).message} Nothing was kept.` };
        }
      },
    };
  }

  /** What a trial is told to the agent; a trial that touched rows and put every table back is kept for its scenario, as the journal says. */
  private told(scenario: string, source: string, trial: CleanupTrial): string {
    const lines = trial.statements.map(
      (statement, k) =>
        `Statement ${k + 1}, ${statement.kind} on ${statement.table}: ${statement.rows} ${statement.rows === 1 ? "row" : "rows"}${statement.shown.length === 0 ? "" : `, such as ${JSON.stringify(statement.shown)}`}.`,
    );
    const counts = (tables: CleanupTrial["tables"]) => tables.map(({ table, before, after }) => `${table}: ${before} → ${after}`).join(", ");
    const touched = trial.statements.some((statement) => statement.rows > 0);
    const drift = trial.drift ?? [];
    const kept = touched && drift.length === 0;
    if (kept) {
      this.tried.set(scenario, { source, statements: trial.statements.map((statement) => statement.sql), trial, at: this.now().toISOString() });
      this.journal.record("info", `The agent tried a cleanup of ${source} for the scenario ${scenario}: ${counts(trial.tables) || "no count changed"}.`);
    }
    return [
      `Tried on ${source}, then rolled back: nothing was kept.`,
      ...lines,
      trial.tables.length === 0 ? "No table lost or gained rows." : `Rows of each table whose count changed, before → after: ${counts(trial.tables)}.`,
      trial.drift === undefined
        ? "The rows could not be counted before the test ran: nothing tells whether the cleanup puts the database back."
        : drift.length === 0
          ? "Every table holds the rows it held before the first run of the test."
          : `Tables that do not hold the rows they held before the first run of the test, before the run → after the cleanup: ${counts(drift)}. Fewer rows: the cleanup takes rows the test did not create. More rows: it leaves some the test created.`,
      !touched
        ? "No statement touched a row: run the test first, then keep each WHERE to what it created."
        : kept
          ? `Check that these are only the rows the test created, cascades included. If they are, call ${PROPOSE} with cleanup: true. If not, correct the WHERE and try again.`
          : "Correct the statements and try again: a cleanup is kept only when it puts every table back.",
    ].join("\n");
  }
}
