import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { CleanupStatement, CleanupTrial, TableCounts } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { CleanupTrials, type CleanupDatabase } from "../src/designer/cleanup-trials.ts";

const NOW = "2026-12-06T10:00:00.000Z";
/** The counts of the shop before the test ran. */
const BEFORE: TableCounts = new Map([
  ["public.customers", 3],
  ["public.orders", 5],
]);

/** A database whose trials say what `trial` gives, and remember what they were asked. */
function shop(trial: (statements: readonly CleanupStatement[]) => CleanupTrial, census: () => Promise<TableCounts> = async () => BEFORE) {
  const asked: { statements: readonly CleanupStatement[]; baseline: TableCounts | undefined }[] = [];
  let counted = 0;
  const database: CleanupDatabase = {
    census: async () => {
      counted += 1;
      return census();
    },
    trial: async (statements, baseline) => {
      asked.push({ statements, baseline });
      return trial(statements);
    },
  };
  return { database, asked, counted: () => counted };
}

/** A trial whose one delete took the customer the test created, and her order by cascade. */
const deleted = (drift: CleanupTrial["drift"]): CleanupTrial => ({
  statements: [
    { sql: "DELETE FROM customers WHERE name = 'Oqas Ada'", kind: "delete", table: "public.customers", rows: 1, shown: [{ id: "7", name: "Oqas Ada" }] },
  ],
  tables: [
    { table: "public.customers", before: 4, after: 3 },
    { table: "public.orders", before: 6, after: 5 },
  ],
  ...(drift === undefined ? {} : { drift }),
});

const trials = (database: CleanupDatabase, journal = new Journal()) => new CleanupTrials(new Map([["shop-db", database]]), journal, () => new Date(NOW));
const tried = (cleanups: CleanupTrials, args: unknown, open: string | null = "create-customer") => cleanups.tool(() => open ?? undefined).execute(args);
const ADA = { source: "shop-db", statements: ["DELETE FROM customers WHERE name = 'Oqas Ada'"] };

describe("the trials of a cleanup", () => {
  it("are offered only when a database may be cleaned", () => {
    assert.equal(new CleanupTrials(new Map(), new Journal(), () => new Date(NOW)).offered, false);
    assert.equal(trials(shop(() => deleted([])).database).offered, true);
  });

  it("count the rows once before the first run of a scenario, and compare each trial with them", async () => {
    const { database, asked, counted } = shop(() => deleted([]));
    const journal = new Journal();
    const cleanups = trials(database, journal);
    await cleanups.before("create-customer");
    await cleanups.before("create-customer");
    assert.equal(counted(), 1);
    assert.equal(
      await tried(cleanups, ADA),
      [
        "Tried on shop-db, then rolled back: nothing was kept.",
        'Statement 1, delete on public.customers: 1 row, such as [{"id":"7","name":"Oqas Ada"}].',
        "Rows of each table whose count changed, before → after: public.customers: 4 → 3, public.orders: 6 → 5.",
        "Every table holds the rows it held before the first run of the test.",
        "Check that these are only the rows the test created, cascades included. If they are, call propose_test with cleanup: true. If not, correct the WHERE and try again.",
      ].join("\n"),
    );
    assert.deepEqual(asked[0], { statements: [{ sql: ADA.statements[0], kind: "delete", table: "public.customers" }], baseline: BEFORE });
    assert.deepEqual(cleanups.last("create-customer"), { source: "shop-db", statements: ADA.statements, trial: deleted([]), at: NOW });
    assert.deepEqual(
      journal.entries().map(({ level, message }) => [level, message]),
      [["info", "The agent tried a cleanup of shop-db for the scenario create-customer: public.customers: 4 → 3, public.orders: 6 → 5."]],
    );
  });

  it("keep no trial that does not put every table back, and say which", async () => {
    const cleanups = trials(shop(() => deleted([{ table: "public.customers", before: 3, after: 2 }])).database);
    await cleanups.before("create-customer");
    const told = String(await tried(cleanups, ADA));
    assert.match(
      told,
      /\nTables that do not hold the rows they held before the first run of the test, before the run → after the cleanup: public\.customers: 3 → 2\. Fewer rows: the cleanup takes rows the test did not create\. More rows: it leaves some the test created\.\nCorrect the statements and try again: a cleanup is kept only when it puts every table back\.$/,
    );
    assert.equal(cleanups.last("create-customer"), undefined);
  });

  it("keep a trial that touched rows when the rows could not be counted before, and say so", async () => {
    const journal = new Journal();
    const cleanups = trials(
      shop(
        () => deleted(undefined),
        async () => {
          throw new Error("The database failed: ECONNREFUSED.");
        },
      ).database,
      journal,
    );
    await cleanups.before("create-customer");
    assert.match(
      String(await tried(cleanups, ADA)),
      /\nThe rows could not be counted before the test ran: nothing tells whether the cleanup puts the database back\.\nCheck that/,
    );
    assert.notEqual(cleanups.last("create-customer"), undefined);
    assert.deepEqual(
      journal.entries()[0]?.message,
      "The rows of shop-db could not be counted before the scenario create-customer ran: The database failed: ECONNREFUSED.",
    );
  });

  it("keep an update that puts back what the test changed, which changes no count", async () => {
    const journal = new Journal();
    const update = {
      sql: "UPDATE customers SET city = 'Zurich' WHERE id = 7",
      kind: "update" as const,
      table: "public.customers",
      rows: 1,
      shown: [{ id: "7" }],
    };
    const cleanups = trials(shop(() => ({ statements: [update], tables: [], drift: [] })).database, journal);
    assert.match(String(await tried(cleanups, { source: "shop-db", statements: [update.sql] })), /\nNo table lost or gained rows\.\n/);
    assert.deepEqual(journal.entries()[0]?.message, "The agent tried a cleanup of shop-db for the scenario create-customer: no count changed.");
  });

  it("keep no trial that touched no row", async () => {
    const cleanups = trials(shop(() => ({ statements: [{ ...deleted([]).statements[0]!, rows: 0, shown: [] }], tables: [], drift: [] })).database);
    const told = String(await tried(cleanups, ADA));
    assert.match(
      told,
      /: 0 rows\.\nNo table lost or gained rows\.\n.*\nNo statement touched a row: run the test first, then keep each WHERE to what it created\.$/,
    );
    assert.equal(cleanups.last("create-customer"), undefined);
  });

  it("are refused with no scenario open, on another database, or with a statement refused, and say what the database answered", async () => {
    const { database, asked } = shop(() => {
      throw new Error("The database failed: 55P03.");
    });
    const cleanups = trials(database);
    assert.deepEqual(await tried(cleanups, ADA, null), { error: "No scenario is open: a cleanup is tried for the test of the scenario being written." });
    assert.deepEqual(await tried(cleanups, { ...ADA, source: "billing" }), { error: "The database billing may not be cleaned: give one of shop-db." });
    assert.deepEqual(await tried(cleanups, { source: "shop-db", statements: ["DELETE FROM customers WHERE id = 7", "TRUNCATE customers"] }), {
      error: "Statement 2: A statement of a cleanup is one DELETE FROM or UPDATE of one table.",
    });
    assert.equal(asked.length, 0);
    assert.deepEqual(await tried(cleanups, ADA), { error: "The database failed: 55P03. Nothing was kept." });
  });
});
