import { KEYS_QUERY, TABLES_QUERY } from "./catalog-query.ts";
import type { CleanupStatement } from "./cleanup-statement.ts";
import { DATABASE_TIMEOUT_MS, type PgConnect, type PgConnection } from "./pg-sql-client.ts";
import pg from "pg";

/** Most rows of each statement a trial shows. */
export const MAX_SHOWN_ROWS = 10;
/** Most characters of each value of a row a trial shows. */
const MAX_VALUE_LENGTH = 80;
/** Longest wait for a lock: a cleanup that would wait on another transaction gives up rather than block it. */
const LOCK_TIMEOUT_MS = 2000;

/** What one statement of a cleanup did, in a trial. */
export interface TriedStatement extends CleanupStatement {
  /** How many rows it deleted or updated. */
  readonly rows: number;
  /** The first of them, as they were before the statement for a delete and after it for an update, each value as text. */
  readonly shown: readonly Readonly<Record<string, string>>[];
}

/** How many rows a table held before a cleanup and after it, for a table whose count it changed. */
export interface CountedTable {
  /** The table, as `schema.table`. */
  readonly table: string;
  readonly before: number;
  readonly after: number;
}

/** What a cleanup did when it ran for real: kept only when every table is back to the counts it was compared with. */
export interface AppliedCleanup {
  /** Whether it was committed; rolled back when not. */
  readonly committed: boolean;
  /** How many rows each statement deleted or updated, in order. */
  readonly rows: readonly number[];
  /** Each table that did not hold the rows of the baseline once the statements ran: empty when committed. */
  readonly drift: readonly CountedTable[];
}

/** How many rows each table of a database holds, by `schema.table`. */
export type TableCounts = ReadonlyMap<string, number>;

/** What a cleanup did in a transaction rolled back: each statement, and each table whose count changed, cascades included. */
export interface CleanupTrial {
  readonly statements: readonly TriedStatement[];
  readonly tables: readonly CountedTable[];
  /**
   * Each table that, once the cleanup ran, does not hold as many rows as the counts it was compared with, which are the
   * `before`; absent when it was compared with none.
   */
  readonly drift?: readonly CountedTable[];
}

const connectWithPg: PgConnect = (connectionString) =>
  new pg.Client({ connectionString, connectionTimeoutMillis: DATABASE_TIMEOUT_MS, query_timeout: DATABASE_TIMEOUT_MS });

/**
 * Runs the statements of a cleanup in a transaction of their own on a PostgreSQL database, and counts its rows.
 *
 * @remarks
 * A census counts the rows of every table, as they are before a test runs. A trial compares with it: a cleanup that
 * puts the database back leaves every table with the rows it held then.
 *
 * A trial runs them, reads what each deleted or updated, counts the rows of the tables they write on and of every
 * table that references them, directly or not, before and after, so that a cascade shows, then rolls back: nothing is
 * kept, and the transaction is never left open. A statement waits for a lock `LOCK_TIMEOUT_MS` at most, and runs
 * `DATABASE_TIMEOUT_MS` at most. Errors never repeat the connection string.
 */
export class CleanupTransaction {
  private readonly connectionString: () => string;
  private readonly connect: PgConnect;

  /**
   * @param connectionString - Gives where the database is, with its credentials; throws when it is not set.
   * @param connect - Makes the connection; the `pg` client when absent.
   */
  public constructor(connectionString: () => string, connect: PgConnect = connectWithPg) {
    this.connectionString = connectionString;
    this.connect = connect;
  }

  /**
   * Counts the rows of every table, in a transaction that only reads.
   *
   * @returns How many rows each table holds.
   * @throws Error when the database cannot be reached or refuses to count, which it says.
   */
  public async census(): Promise<TableCounts> {
    return this.rolledBack("BEGIN READ ONLY", async (connection) => {
      const { rows } = await connection.query(TABLES_QUERY);
      const tables = rows.map((row) => `${String(row["schema"])}.${String(row["table"])}`);
      const counted = await counts(connection, tables);
      return new Map(tables.map((table, k) => [table, counted[k]!]));
    });
  }

  /**
   * Runs the statements, says what they did, and rolls back.
   *
   * @param statements - The statements, read by `cleanupStatement`, in order.
   * @param baseline - Counts to compare every table with once the statements ran, such as those taken before the test
   *   ran; none when absent.
   * @returns What they did.
   * @throws Error when the database cannot be reached or refuses a statement, which it says.
   */
  public async trial(statements: readonly CleanupStatement[], baseline?: TableCounts): Promise<CleanupTrial> {
    return this.rolledBack("BEGIN", async (connection) => {
      const watched = await referencing(
        connection,
        statements.map((statement) => statement.table),
      );
      const before = await counts(connection, watched);
      const tried: TriedStatement[] = [];
      for (const statement of statements) {
        const { rows } = await connection.query(`${statement.sql} RETURNING *`);
        tried.push({ ...statement, rows: rows.length, shown: rows.slice(0, MAX_SHOWN_ROWS).map(shownRow) });
      }
      const after = await counts(connection, watched);
      const tables = watched.map((table, k) => ({ table, before: before[k]!, after: after[k]! })).filter((counted) => counted.before !== counted.after);
      return baseline === undefined ? { statements: tried, tables } : { statements: tried, tables, drift: await drifted(connection, baseline) };
    });
  }

  /**
   * Runs the statements for real, then keeps what they did only when every table holds the rows of the baseline.
   *
   * @remarks
   * The statements and the counts run in one transaction: it is committed when no table drifted from the baseline,
   * such as rows another run wrote meanwhile or rows the cleanup should not have touched, and rolled back otherwise.
   *
   * @param statements - The statements, read by `cleanupStatement`, in order.
   * @param baseline - The counts of every table before the tests ran.
   * @returns What they did, and whether it was kept.
   * @throws Error when the database cannot be reached or refuses a statement, which it says; nothing is kept then.
   */
  public async apply(statements: readonly CleanupStatement[], baseline: TableCounts): Promise<AppliedCleanup> {
    return this.transaction("BEGIN", async (connection) => {
      const rows: number[] = [];
      for (const statement of statements) rows.push((await connection.query(`${statement.sql} RETURNING 1`)).rows.length);
      const drift = await drifted(connection, baseline);
      return { value: { committed: drift.length === 0, rows, drift }, commit: drift.length === 0 };
    });
  }

  /** Runs some work in a transaction it opens with `begin`, then rolls back, whatever the work did. */
  private async rolledBack<T>(begin: string, work: (connection: PgConnection) => Promise<T>): Promise<T> {
    return this.transaction(begin, async (connection) => ({ value: await work(connection), commit: false }));
  }

  /** Runs some work in a transaction it opens with `begin`, then commits when the work says so, and rolls back otherwise or when it fails. */
  private async transaction<T>(begin: string, work: (connection: PgConnection) => Promise<{ value: T; commit: boolean }>): Promise<T> {
    const connection = this.connect(this.connectionString());
    try {
      await connection.connect();
      await connection.query(begin);
      let ended = "ROLLBACK";
      try {
        await connection.query(`SET LOCAL statement_timeout = ${DATABASE_TIMEOUT_MS}`);
        await connection.query(`SET LOCAL lock_timeout = ${LOCK_TIMEOUT_MS}`);
        const { value, commit } = await work(connection);
        if (commit) ended = "COMMIT";
        return value;
      } finally {
        await connection.query(ended);
      }
    } catch (failure) {
      throw new Error(`The database failed: ${describe(failure)}.`, { cause: failure });
    } finally {
      await connection.end();
    }
  }
}

/** The tables written on, then every table that references one of them, directly or not, each once. */
async function referencing(connection: PgConnection, written: readonly string[]): Promise<string[]> {
  const { rows } = await connection.query(KEYS_QUERY);
  const referencedBy = new Map<string, string[]>();
  for (const row of rows.filter((key) => key["kind"] === "f")) {
    const referenced = `${String(row["referenced_schema"])}.${String(row["referenced_table"])}`;
    referencedBy.set(referenced, [...(referencedBy.get(referenced) ?? []), `${String(row["schema"])}.${String(row["table"])}`]);
  }
  const tables = [...new Set(written)];
  for (let k = 0; k < tables.length; k++) for (const table of referencedBy.get(tables[k]!) ?? []) if (!tables.includes(table)) tables.push(table);
  return tables;
}

/** Each table of the baseline that does not hold as many rows now, `before` being the baseline. */
async function drifted(connection: PgConnection, baseline: TableCounts): Promise<CountedTable[]> {
  const compared = [...baseline.keys()];
  const now = await counts(connection, compared);
  return compared.map((table, k) => ({ table, before: baseline.get(table)!, after: now[k]! })).filter((counted) => counted.before !== counted.after);
}

/** How many rows each table holds. */
async function counts(connection: PgConnection, tables: readonly string[]): Promise<number[]> {
  const counted: number[] = [];
  for (const table of tables) {
    const [schema, name] = [table.slice(0, table.indexOf(".")), table.slice(table.indexOf(".") + 1)];
    const { rows } = await connection.query(`SELECT count(*)::text AS count FROM ${quoted(schema)}.${quoted(name)}`);
    counted.push(Number(rows[0]!["count"]));
  }
  return counted;
}

/** A name of SQL, quoted. */
function quoted(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** A row as a trial shows it: each value as text, a date in ISO, any other value that is not a text in JSON, cut. */
function shownRow(row: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => {
      const text = value === null ? "NULL" : value instanceof Date ? value.toISOString() : typeof value === "string" ? value : JSON.stringify(value);
      return [column, text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text];
    }),
  );
}

/** A readable reason for a driver error, which may come with an empty message. */
function describe(failure: unknown): string {
  const { message, code } = failure as { message?: string; code?: string };
  return message || code || "unknown error";
}
