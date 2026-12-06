import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { cleanupStatement, type CleanupStatement } from "../src/postgresql/cleanup-statement.ts";
import { CleanupTransaction, MAX_SHOWN_ROWS } from "../src/postgresql/cleanup-transaction.ts";
import type { PgConnection } from "../src/postgresql/pg-sql-client.ts";

const statement = (text: string) => cleanupStatement(text) as CleanupStatement;

/** A row of the statistics of a table, as PostgreSQL gives it. */
const counted = (table: string, inserted: number, updated = 0, deleted = 0) => ({
  schema: "public",
  table,
  inserted: String(inserted),
  updated: String(updated),
  deleted: String(deleted),
});

/**
 * A database whose statistics give each reading in turn, the last one again after them, and whose transaction deleted
 * a customer and her three orders by cascade. Every query is remembered.
 */
function database(readings: Record<string, unknown>[][] = [[counted("customers", 3)]], failing?: string, code?: string) {
  const sent: string[] = [];
  let reading = 0;
  const connection: PgConnection = {
    connect: async () => {
      sent.push("connect");
    },
    query: async (text: string) => {
      sent.push(text.split("\n")[0]!.trim());
      if (failing !== undefined && text.startsWith(failing)) throw Object.assign(new Error(""), code === undefined ? {} : { code });
      if (text.includes("pg_stat_user_tables")) return { fields: [], rows: readings[Math.min(reading++, readings.length - 1)]! };
      if (text.includes("pg_stat_xact_user_tables")) return { fields: [], rows: [counted("customers", 0, 0, 1), counted("orders", 0, 0, 3)] };
      if (text.startsWith("DELETE"))
        return {
          fields: [],
          rows: [{ id: 7, name: "Oqas Ada", born: new Date("2000-01-02T00:00:00.000Z"), tags: ["vip"], note: null, bio: "x".repeat(100) }],
        };
      if (text.startsWith("UPDATE")) return { fields: [], rows: Array.from({ length: 12 }, (_, k) => ({ id: k })) };
      return { fields: [], rows: [] };
    },
    end: async () => {
      sent.push("end");
    },
  };
  return { sent, connect: () => connection };
}

const pauses: number[] = [];
const pause = async (ms: number) => void pauses.push(ms);

describe("a cleanup tried in a transaction", () => {
  it("says what each statement touched and what the transaction did to each table, cascades included, then rolls back", async () => {
    const { sent, connect } = database();
    const trial = await new CleanupTransaction(() => "postgresql://x", connect, pause).trial([
      statement("DELETE FROM customers WHERE name = 'Oqas Ada'"),
      statement("UPDATE orders SET note = NULL WHERE note = 'Oqas'"),
    ]);
    assert.deepEqual(trial.statements[0], {
      sql: "DELETE FROM customers WHERE name = 'Oqas Ada'",
      kind: "delete",
      table: "public.customers",
      rows: 1,
      shown: [{ id: "7", name: "Oqas Ada", born: "2000-01-02T00:00:00.000Z", tags: '["vip"]', note: "NULL", bio: `${"x".repeat(80)}…` }],
    });
    // The rows shown are the first ones only.
    assert.deepEqual([trial.statements[1]!.rows, trial.statements[1]!.shown.length], [12, MAX_SHOWN_ROWS]);
    assert.deepEqual(trial.effects, [
      { table: "public.customers", inserted: 0, updated: 0, deleted: 1 },
      { table: "public.orders", inserted: 0, updated: 0, deleted: 3 },
    ]);
    assert.deepEqual(sent, [
      "connect",
      "BEGIN",
      "SET LOCAL statement_timeout = 5000",
      "SET LOCAL lock_timeout = 2000",
      "DELETE FROM customers WHERE name = 'Oqas Ada' RETURNING *",
      "UPDATE orders SET note = NULL WHERE note = 'Oqas' RETURNING *",
      "SELECT schemaname AS schema, relname AS table, n_tup_ins::text AS inserted, n_tup_upd::text AS updated,",
      "ROLLBACK",
      "end",
    ]);
  });

  it("rolls back and closes the connection when a statement fails, and says why without the connection string", async () => {
    const { sent, connect } = database(undefined, "DELETE", "55P03");
    await assert.rejects(
      new CleanupTransaction(() => "postgresql://user:pw@x", connect, pause).trial([statement("DELETE FROM customers WHERE id = 7")]),
      new Error("The database failed: 55P03."),
    );
    assert.deepEqual(sent.slice(-2), ["ROLLBACK", "end"]);
  });

  it("reaches PostgreSQL itself by default, and fails when it does not answer", async () => {
    await assert.rejects(
      new CleanupTransaction(() => "postgresql://oqas@127.0.0.1:1/none").trial([statement("DELETE FROM customers WHERE id = 7")]),
      /^Error: The database failed: /,
    );
  });

  it("reads the activity of every table again, a second apart, until eleven readings agree", async () => {
    pauses.length = 0;
    const settled = [counted("customers", 5, 1, 2)];
    const { connect } = database([[counted("customers", 4)], settled]);
    const activity = await new CleanupTransaction(() => "postgresql://x", connect, pause).activity();
    assert.deepEqual([...activity], [["public.customers", { inserted: 5, updated: 1, deleted: 2 }]]);
    // The first reading differs from the second, which the ten after it agree with.
    assert.deepEqual(
      pauses,
      Array.from({ length: 11 }, () => 1000),
    );
  });

  it("gives the activity as it stands after thirty readings that never settle", async () => {
    pauses.length = 0;
    const moving = Array.from({ length: 40 }, (_, k) => [counted("customers", k)]);
    const activity = await new CleanupTransaction(() => "postgresql://x", database(moving).connect, pause).activity();
    assert.deepEqual(activity.get("public.customers")?.inserted, 29);
    assert.equal(pauses.length, 29);
  });

  it("waits a second between two readings by default", async () => {
    const { connect } = database();
    const connection = connect();
    const query = connection.query.bind(connection);
    let readings = 0;
    connection.query = async (text: string) => {
      if (text.includes("pg_stat_user_tables") && ++readings === 2) throw new Error("gone");
      return query(text);
    };
    const started = Date.now();
    await assert.rejects(
      new CleanupTransaction(
        () => "postgresql://x",
        () => connection,
      ).activity(),
      new Error("The database failed: gone."),
    );
    assert.ok(Date.now() - started >= 990);
  });

  it("says the error is unknown when the driver gives neither a message nor a code", async () => {
    await assert.rejects(
      new CleanupTransaction(() => "postgresql://x", database(undefined, "SELECT").connect, pause).activity(),
      new Error("The database failed: unknown error."),
    );
  });
});
