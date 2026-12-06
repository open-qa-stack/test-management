import type { CleanupStatement } from "./cleanup-statement.ts";
import { DATABASE_TIMEOUT_MS, type PgConnect, type PgConnection } from "./pg-sql-client.ts";
import pg from "pg";

/** Most rows of each statement a trial shows. */
export const MAX_SHOWN_ROWS = 10;
/** Most characters of each value of a row a trial shows. */
const MAX_VALUE_LENGTH = 80;
/** Longest wait for a lock: a cleanup that would wait on another transaction gives up rather than block it. */
const LOCK_TIMEOUT_MS = 2000;
/** Time between two readings of the activity of the tables. */
const READING_INTERVAL_MS = 1000;
/**
 * How many readings in a row must agree for the activity to be settled: a server publishes what an idle connection
 * wrote within ten seconds at most.
 */
const SETTLED_READINGS = 11;
/** Most readings of the activity before it is given as it stands. */
const MAX_READINGS = 30;

/** The counters of the statistics of PostgreSQL for every table, cheap to read whatever the size of the tables. */
const ACTIVITY_QUERY = `SELECT schemaname AS schema, relname AS table, n_tup_ins::text AS inserted, n_tup_upd::text AS updated,
    n_tup_del::text AS deleted
  FROM pg_catalog.pg_stat_user_tables
  ORDER BY schemaname, relname`;
/** What the transaction under way did to each table, cascades included. */
const TRANSACTION_QUERY = `SELECT schemaname AS schema, relname AS table, n_tup_ins::text AS inserted, n_tup_upd::text AS updated,
    n_tup_del::text AS deleted
  FROM pg_catalog.pg_stat_xact_user_tables
  WHERE n_tup_ins + n_tup_upd + n_tup_del > 0
  ORDER BY schemaname, relname`;

/** How many rows were inserted, updated and deleted in a table. */
export interface TableActivity {
  readonly inserted: number;
  readonly updated: number;
  readonly deleted: number;
}

/** The activity of each table of a database, by `schema.table`, as the statistics of PostgreSQL count it since they started. */
export type Activity = ReadonlyMap<string, TableActivity>;

/** What a transaction did to a table. */
export interface TableEffect extends TableActivity {
  /** The table, as `schema.table`. */
  readonly table: string;
}

/** What one statement of a cleanup did, in a trial. */
export interface TriedStatement extends CleanupStatement {
  /** How many rows it deleted or updated. */
  readonly rows: number;
  /** The first of them, as they were before the statement for a delete and after it for an update, each value as text. */
  readonly shown: readonly Readonly<Record<string, string>>[];
}

/** What a cleanup did in a transaction rolled back: each statement, and each table it changed, cascades included. */
export interface CleanupTrial {
  readonly statements: readonly TriedStatement[];
  /** Each table it inserted, updated or deleted rows of, in the order of their names. */
  readonly effects: readonly TableEffect[];
}

const connectWithPg: PgConnect = (connectionString) =>
  new pg.Client({ connectionString, connectionTimeoutMillis: DATABASE_TIMEOUT_MS, query_timeout: DATABASE_TIMEOUT_MS });

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Tries the statements of a cleanup on a PostgreSQL database, and reads which tables are written.
 *
 * @remarks
 * Nothing counts the rows of a table: a database may hold hundreds of tables of millions of rows. The activity reads
 * the counters PostgreSQL keeps of the rows inserted, updated and deleted in each table, again until they settle, since
 * a server publishes them a few seconds late; what changed between two readings is what was written meanwhile, a
 * transaction rolled back included. A trial runs the statements in a transaction, reads what each deleted or updated,
 * reads what the transaction did to every table, cascades included, then rolls back: nothing is kept, and the
 * transaction is never left open. A statement waits for a lock `LOCK_TIMEOUT_MS` at most, and runs
 * `DATABASE_TIMEOUT_MS` at most. Errors never repeat the connection string.
 */
export class CleanupTransaction {
  private readonly connectionString: () => string;
  private readonly connect: PgConnect;
  private readonly pause: (ms: number) => Promise<void>;

  /**
   * @param connectionString - Gives where the database is, with its credentials; throws when it is not set.
   * @param connect - Makes the connection; the `pg` client when absent.
   * @param pause - Waits between two readings of the activity.
   */
  public constructor(connectionString: () => string, connect: PgConnect = connectWithPg, pause: (ms: number) => Promise<void> = sleep) {
    this.connectionString = connectionString;
    this.connect = connect;
    this.pause = pause;
  }

  /**
   * Reads the activity of every table, again until it settles.
   *
   * @returns The activity of each table.
   * @throws Error when the database cannot be reached or refuses to read its statistics, which it says.
   */
  public async activity(): Promise<Activity> {
    return this.connected(async (connection) => {
      let last = await read(connection, ACTIVITY_QUERY);
      for (let readings = 1, agreeing = 1; agreeing < SETTLED_READINGS && readings < MAX_READINGS; readings++) {
        await this.pause(READING_INTERVAL_MS);
        const next = await read(connection, ACTIVITY_QUERY);
        agreeing = same(last, next) ? agreeing + 1 : 1;
        last = next;
      }
      return new Map(last.map(({ table, ...counted }) => [table, counted]));
    });
  }

  /**
   * Runs the statements, says what they did, and rolls back.
   *
   * @param statements - The statements, read by `cleanupStatement`, in order.
   * @returns What they did.
   * @throws Error when the database cannot be reached or refuses a statement, which it says.
   */
  public async trial(statements: readonly CleanupStatement[]): Promise<CleanupTrial> {
    return this.connected(async (connection) => {
      await connection.query("BEGIN");
      try {
        await connection.query(`SET LOCAL statement_timeout = ${DATABASE_TIMEOUT_MS}`);
        await connection.query(`SET LOCAL lock_timeout = ${LOCK_TIMEOUT_MS}`);
        const tried: TriedStatement[] = [];
        for (const statement of statements) {
          const { rows } = await connection.query(`${statement.sql} RETURNING *`);
          tried.push({ ...statement, rows: rows.length, shown: rows.slice(0, MAX_SHOWN_ROWS).map(shownRow) });
        }
        return { statements: tried, effects: await read(connection, TRANSACTION_QUERY) };
      } finally {
        await connection.query("ROLLBACK");
      }
    });
  }

  /** Runs some work on a connection of its own, closed after it, its failure said without the connection string. */
  private async connected<T>(work: (connection: PgConnection) => Promise<T>): Promise<T> {
    const connection = this.connect(this.connectionString());
    try {
      await connection.connect();
      return await work(connection);
    } catch (failure) {
      throw new Error(`The database failed: ${describe(failure)}.`, { cause: failure });
    } finally {
      await connection.end();
    }
  }
}

/** The activity a query of the statistics gives of each table. */
async function read(connection: PgConnection, query: string): Promise<TableEffect[]> {
  const { rows } = await connection.query(query);
  return rows.map((row) => ({
    table: `${String(row["schema"])}.${String(row["table"])}`,
    inserted: Number(row["inserted"]),
    updated: Number(row["updated"]),
    deleted: Number(row["deleted"]),
  }));
}

/** Whether two readings of the activity agree. */
function same(one: readonly TableEffect[], other: readonly TableEffect[]): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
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
