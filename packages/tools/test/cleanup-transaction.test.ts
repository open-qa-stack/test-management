import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { KEYS_QUERY, TABLES_QUERY } from "../src/postgresql/catalog-query.ts";
import { cleanupStatement, type CleanupStatement } from "../src/postgresql/cleanup-statement.ts";
import { CleanupTransaction, MAX_SHOWN_ROWS } from "../src/postgresql/cleanup-transaction.ts";
import type { PgConnection } from "../src/postgresql/pg-sql-client.ts";

const statement = (text: string) => cleanupStatement(text) as CleanupStatement;

/**
 * A database of customers and their orders, whose order lines cascade from the orders: the delete of the customer
 * Ada removes her row, her two orders and their three lines. Every query is remembered.
 */
function database(failing?: string, code?: string) {
  const sent: string[] = [];
  let deleted = false;
  const counts: Record<string, [number, number]> = {
    '"public"."customers"': [3, 2],
    '"public"."orders"': [5, 3],
    '"public"."order_lines"': [9, 6],
    '"audit"."events"': [4, 4],
  };
  const connection: PgConnection = {
    connect: async () => {
      sent.push("connect");
    },
    query: async (text: string) => {
      sent.push(text);
      if (failing !== undefined && text.startsWith(failing)) throw Object.assign(new Error(""), code === undefined ? {} : { code });
      if (text === TABLES_QUERY)
        return {
          fields: [],
          rows: [
            { schema: "public", table: "customers" },
            { schema: "public", table: "orders" },
            { schema: "public", table: "order_lines" },
            { schema: "audit", table: "events" },
          ],
        };
      if (text === KEYS_QUERY)
        return {
          fields: [],
          rows: [
            { schema: "public", table: "customers", kind: "p" },
            { schema: "public", table: "orders", kind: "f", referenced_schema: "public", referenced_table: "customers" },
            { schema: "public", table: "order_lines", kind: "f", referenced_schema: "public", referenced_table: "orders" },
            { schema: "audit", table: "events", kind: "f", referenced_schema: "public", referenced_table: "orders" },
            { schema: "public", table: "orders", kind: "f", referenced_schema: "public", referenced_table: "orders" },
          ],
        };
      const counted = /^SELECT count\(\*\)::text AS count FROM (.+)$/.exec(text);
      if (counted !== null) return { fields: [], rows: [{ count: String(counts[counted[1]!]![deleted ? 1 : 0]) }] };
      if (text.startsWith("DELETE")) {
        deleted = true;
        return {
          fields: [],
          rows: [{ id: 7, name: "Oqas Ada", born: new Date("2000-01-02T00:00:00.000Z"), tags: ["vip"], note: null, bio: "x".repeat(100) }],
        };
      }
      if (text.startsWith("UPDATE")) return { fields: [], rows: Array.from({ length: 12 }, (_, k) => ({ id: k })) };
      return { fields: [], rows: [] };
    },
    end: async () => {
      sent.push("end");
    },
  };
  return { sent, connect: () => connection };
}

describe("a cleanup tried in a transaction", () => {
  it("says what each statement touched and which tables lost rows, cascades included, then rolls back", async () => {
    const { sent, connect } = database();
    const trial = await new CleanupTransaction(() => "postgresql://x", connect).trial([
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
    // A table no statement changed the count of is not told.
    assert.deepEqual(trial.tables, [
      { table: "public.customers", before: 3, after: 2 },
      { table: "public.orders", before: 5, after: 3 },
      { table: "public.order_lines", before: 9, after: 6 },
    ]);
    assert.deepEqual(sent, [
      "connect",
      "BEGIN",
      "SET LOCAL statement_timeout = 5000",
      "SET LOCAL lock_timeout = 2000",
      KEYS_QUERY,
      'SELECT count(*)::text AS count FROM "public"."customers"',
      'SELECT count(*)::text AS count FROM "public"."orders"',
      'SELECT count(*)::text AS count FROM "public"."order_lines"',
      'SELECT count(*)::text AS count FROM "audit"."events"',
      "DELETE FROM customers WHERE name = 'Oqas Ada' RETURNING *",
      "UPDATE orders SET note = NULL WHERE note = 'Oqas' RETURNING *",
      'SELECT count(*)::text AS count FROM "public"."customers"',
      'SELECT count(*)::text AS count FROM "public"."orders"',
      'SELECT count(*)::text AS count FROM "public"."order_lines"',
      'SELECT count(*)::text AS count FROM "audit"."events"',
      "ROLLBACK",
      "end",
    ]);
    assert.ok(!sent.includes("COMMIT"));
  });

  it("rolls back and closes the connection when a statement fails, and says why without the connection string", async () => {
    const { sent, connect } = database("DELETE", "55P03");
    await assert.rejects(
      new CleanupTransaction(() => "postgresql://user:pw@x", connect).trial([statement("DELETE FROM customers WHERE id = 7")]),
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

  it("counts every table in a transaction that only reads", async () => {
    const { sent, connect } = database();
    const census = await new CleanupTransaction(() => "postgresql://x", connect).census();
    assert.deepEqual(
      [...census],
      [
        ["public.customers", 3],
        ["public.orders", 5],
        ["public.order_lines", 9],
        ["audit.events", 4],
      ],
    );
    assert.deepEqual(sent.slice(0, 5), ["connect", "BEGIN READ ONLY", "SET LOCAL statement_timeout = 5000", "SET LOCAL lock_timeout = 2000", TABLES_QUERY]);
    assert.deepEqual(sent.slice(-2), ["ROLLBACK", "end"]);
  });

  it("compares every table, once the cleanup ran, with the counts of before the test", async () => {
    const tried = (baseline: [string, number][]) =>
      new CleanupTransaction(() => "postgresql://x", database().connect).trial([statement("DELETE FROM customers WHERE name = 'Oqas Ada'")], new Map(baseline));
    const back = [
      ["public.customers", 2],
      ["public.orders", 3],
      ["public.order_lines", 6],
      ["audit.events", 4],
    ] as [string, number][];
    assert.deepEqual((await tried(back)).drift, []);
    // The cleanup took a customer the test did not create.
    assert.deepEqual((await tried([["public.customers", 3], ...back.slice(1)])).drift, [{ table: "public.customers", before: 3, after: 2 }]);
  });

  it("says the error is unknown when the driver gives neither a message nor a code", async () => {
    await assert.rejects(new CleanupTransaction(() => "postgresql://x", database("BEGIN").connect).census(), new Error("The database failed: unknown error."));
  });

  it("keeps a cleanup run for real only when every table is back to the counts of before the tests", async () => {
    const back = new Map([
      ["public.customers", 2],
      ["public.orders", 3],
    ]);
    const kept = database();
    const applied = await new CleanupTransaction(() => "postgresql://x", kept.connect).apply(
      [statement("DELETE FROM customers WHERE name = 'Oqas Ada'")],
      back,
    );
    assert.deepEqual(applied, { committed: true, rows: [1], drift: [] });
    assert.deepEqual(kept.sent.slice(4), [
      "DELETE FROM customers WHERE name = 'Oqas Ada' RETURNING 1",
      'SELECT count(*)::text AS count FROM "public"."customers"',
      'SELECT count(*)::text AS count FROM "public"."orders"',
      "COMMIT",
      "end",
    ]);
    const refused = database();
    const drifted = await new CleanupTransaction(() => "postgresql://x", refused.connect).apply(
      [statement("DELETE FROM customers WHERE name = 'Oqas Ada'")],
      new Map([["public.customers", 3]]),
    );
    assert.deepEqual(drifted, { committed: false, rows: [1], drift: [{ table: "public.customers", before: 3, after: 2 }] });
    assert.deepEqual(refused.sent.slice(-2), ["ROLLBACK", "end"]);
    assert.ok(!refused.sent.includes("COMMIT"));
  });
});
