import type { ToolDefinition } from "@open-qa-stack/domain";
import {
  cleanupStatement,
  MAX_CLEANUP_STATEMENTS,
  type Activity,
  type CleanupStatement,
  type CleanupTrial,
  type TableActivity,
  type TableEffect,
} from "@open-qa-stack/tools";
import type { Journal } from "../common/journal.ts";
import type { ProposedCleanup } from "./design-state.ts";

/** Name of the tool that tries the SQL that removes what a test created. */
export const CLEANUP_TOOL = "try_cleanup";
/** Name of the tool the designer closes a scenario with, which takes the cleanup tried last. */
const PROPOSE = "propose_test";

/** A database a cleanup may be tried on. */
export interface CleanupDatabase {
  /**
   * Reads how many rows were inserted, updated and deleted in each table, once the counters settled.
   *
   * @returns The activity of each table.
   * @throws Error when the database cannot be reached or refuses to read its statistics.
   */
  activity(): Promise<Activity>;
  /**
   * Runs the statements in a transaction, says what they did to each table, and rolls back.
   *
   * @param statements - The statements, in order.
   * @returns What they did.
   * @throws Error when the database cannot be reached or refuses a statement.
   */
  trial(statements: readonly CleanupStatement[]): Promise<CleanupTrial>;
}

/** A database a cleanup may be tried on, with the variable that holds its connection string. */
export interface CleanupSource {
  readonly database: CleanupDatabase;
  /** The variable that holds its connection string, which a test reads to run its cleanup. */
  readonly variable: string;
}

/** What a scenario wrote in a database, and what its trials did, which the counters of the database count as well. */
interface Watched {
  /** The activity before its first run; `undefined` when it could not be read. */
  readonly before: Activity | undefined;
  /** What the trials of the scenario did, each rolled back. */
  readonly trials: TableEffect[];
}

/** No row inserted, updated or deleted. */
const NONE: TableActivity = { inserted: 0, updated: 0, deleted: 0 };

/**
 * The trials of the SQL that removes what the tests of a design create, in the databases the configuration lets the
 * agents clean, `writes: "cleanup"`.
 *
 * @remarks
 * The SQL is the last resort of a test that writes: one that makes data of its own may leave them, and one that cannot
 * removes them through the API or the screens first. Before the first run of a test that writes, the harness reads
 * how many rows were inserted, updated and deleted in each table, from the statistics of PostgreSQL, which cost the
 * same whatever the size of the tables. The agent then tries the SQL with `try_cleanup`: each statement is read by
 * `cleanupStatement` first, then all run in a transaction rolled back, which tells which rows each touched and what it
 * did to each table, cascades included. Nothing is kept. The harness compares it with what the test wrote, the
 * counters read again less what they were before and what the trials did: a cleanup that removes from a table more
 * rows than the test added takes rows it did not create; one that removes fewer leaves some. The last trial of a
 * scenario that touched rows and matches what the test wrote is what `propose_test` with `cleanup` keeps.
 */
export class CleanupTrials {
  private readonly databases: ReadonlyMap<string, CleanupSource>;
  private readonly journal: Journal;
  private readonly now: () => Date;
  /** The last trial that touched rows and matched what the test wrote, by scenario. */
  private readonly tried = new Map<string, ProposedCleanup>();
  /** What each scenario wrote, by scenario then source. */
  private readonly watched = new Map<string, Map<string, Watched>>();

  /**
   * @param databases - The databases a cleanup may be tried on, each with its variable, by the identifier of their source.
   * @param journal - Where each trial is written.
   * @param now - The clock of the dates.
   */
  public constructor(databases: ReadonlyMap<string, CleanupSource>, journal: Journal, now: () => Date) {
    this.databases = databases;
    this.journal = journal;
    this.now = now;
  }

  /** Whether a cleanup may be tried on some database. */
  public get offered(): boolean {
    return this.databases.size > 0;
  }

  /**
   * The cleanup a scenario last tried that touched rows and matched what its test wrote.
   *
   * @param scenario - The identifier of the scenario.
   * @returns It; `undefined` when it tried none.
   */
  public last(scenario: string): ProposedCleanup | undefined {
    return this.tried.get(scenario);
  }

  /**
   * Reads the activity of each database before the first run of the test of a scenario; once only.
   *
   * @param scenario - The identifier of the scenario.
   */
  public async before(scenario: string): Promise<void> {
    if (this.watched.has(scenario)) return;
    const watched = new Map<string, Watched>();
    this.watched.set(scenario, watched);
    for (const [source, { database }] of this.databases) {
      const before = await database.activity().catch((failure: unknown) => {
        this.journal.record("error", `The activity of ${source} could not be read before the scenario ${scenario} ran: ${(failure as Error).message}`);
        return undefined;
      });
      watched.set(source, { before, trials: [] });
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
      description: `The last resort of a test that writes: tries the SQL that removes what the test of the scenario creates in a database, or puts back what it changes, and keeps nothing. Prefer data of the test's own, which it may leave, then a removal through the API or the screens. The statements run in a transaction that is rolled back; the result tells which rows each touched, what they did to each table, cascades included, and how that compares with what the test wrote since before its first run. Each statement is one DELETE FROM or UPDATE of one table, with a WHERE kept to values the scenario made up, such as the name it typed. Run the test first, so that its rows are there. Once a trial removes exactly what the test created, call ${PROPOSE} with cleanup.`,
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
        const database = this.databases.get(source)?.database;
        if (database === undefined) return { error: `The database ${source} may not be cleaned: give one of ${sources.join(", ")}.` };
        const read = statements.map(cleanupStatement);
        const refused = read.flatMap((statement, k) => ("error" in statement ? [`Statement ${k + 1}: ${statement.error}`] : []));
        if (refused.length > 0) return { error: refused.join("\n") };
        const watched = this.watched.get(scenario)?.get(source);
        try {
          const written = await this.written(database, watched);
          const trial = await database.trial(read as CleanupStatement[]);
          // Its rollback counts in the activity of the database as well: it is taken off what the test wrote.
          watched?.trials.push(...trial.effects);
          return this.told(scenario, source, trial, written);
        } catch (failure) {
          return { error: `${(failure as Error).message} Nothing was kept.` };
        }
      },
    };
  }

  /** What the test of a scenario wrote since before its first run, by table; `undefined` when the activity was not read before. */
  private async written(database: CleanupDatabase, watched: Watched | undefined): Promise<TableEffect[] | undefined> {
    if (watched?.before === undefined) return undefined;
    const { before, trials } = watched;
    const now = await database.activity();
    return [...now]
      .map(([table, counted]) => {
        const earlier = before.get(table) ?? NONE;
        const ours = trials.filter((effect) => effect.table === table);
        const delta = (key: keyof TableActivity) => counted[key] - earlier[key] - ours.reduce((sum, effect) => sum + effect[key], 0);
        return { table, inserted: delta("inserted"), updated: delta("updated"), deleted: delta("deleted") };
      })
      .filter(({ inserted, updated, deleted }) => inserted !== 0 || updated !== 0 || deleted !== 0);
  }

  /** What a trial is told to the agent; a trial that touched rows and matches what the test wrote is kept for its scenario, as the journal says. */
  private told(scenario: string, source: string, trial: CleanupTrial, written: TableEffect[] | undefined): string {
    const lines = trial.statements.map(
      (statement, k) =>
        `Statement ${k + 1}, ${statement.kind} on ${statement.table}: ${statement.rows} ${statement.rows === 1 ? "row" : "rows"}${statement.shown.length === 0 ? "" : `, such as ${JSON.stringify(statement.shown)}`}.`,
    );
    const touched = trial.statements.some((statement) => statement.rows > 0);
    const mismatches = written === undefined ? [] : mismatched(written, trial.effects);
    const kept = touched && mismatches.length === 0;
    if (kept) {
      this.tried.set(scenario, {
        source,
        variable: this.databases.get(source)!.variable,
        statements: trial.statements.map((statement) => statement.sql),
        trial,
        at: this.now().toISOString(),
      });
      this.journal.record("info", `The agent tried a cleanup of ${source} for the scenario ${scenario}: ${described(trial.effects)}.`);
    }
    return [
      `Tried on ${source}, then rolled back: nothing was kept.`,
      ...lines,
      trial.effects.length === 0 ? "No table changed." : `What it did to each table, cascades included: ${described(trial.effects)}.`,
      written === undefined
        ? "What the test wrote could not be read before it ran: nothing tells whether the cleanup removes only what it created."
        : `What the test wrote since before its first run: ${written.length === 0 ? "nothing" : described(written)}.`,
      ...mismatches,
      !touched
        ? "No statement touched a row: run the test first, then keep each WHERE to what it created."
        : kept
          ? `Check that these are only the rows the test created. If they are, call ${PROPOSE} with cleanup: true: the harness then gives the post-script the test runs these statements with at its end. If not, correct the WHERE and try again.`
          : "Correct the statements and try again: a cleanup is kept only when it removes what the test created, and nothing else. If something else wrote in the database meanwhile, try again once it stopped.",
    ].join("\n");
  }
}

/** Each table where a cleanup does not undo what the test wrote, said in a sentence. */
function mismatched(written: readonly TableEffect[], effects: readonly TableEffect[]): string[] {
  const tables = [...new Set([...written, ...effects].map(({ table }) => table))].toSorted((a, b) => a.localeCompare(b));
  return tables.flatMap((table) => {
    const test = written.find((effect) => effect.table === table) ?? NONE;
    const cleanup = effects.find((effect) => effect.table === table) ?? NONE;
    const added = Math.max(test.inserted - test.deleted, 0);
    const removed = cleanup.deleted - cleanup.inserted;
    const found: string[] = [];
    if (removed > added) found.push(`${table}: the cleanup removes ${removed} rows, and the test added ${added}: it takes rows the test did not create.`);
    else if (added > removed) found.push(`${table}: the test added ${added} rows, and the cleanup removes ${removed}: it leaves rows the test created.`);
    if (cleanup.updated > test.updated)
      found.push(`${table}: the cleanup updates ${cleanup.updated} rows, and the test changed ${test.updated}: it changes rows the test did not.`);
    return found;
  });
}

/** What was done to each table, in a few words. */
function described(effects: readonly TableEffect[]): string {
  return effects
    .map(({ table, inserted, updated, deleted }) =>
      [`${table}:`, inserted === 0 ? "" : ` ${inserted} inserted`, updated === 0 ? "" : ` ${updated} updated`, deleted === 0 ? "" : ` ${deleted} deleted`].join(
        "",
      ),
    )
    .join(", ");
}
