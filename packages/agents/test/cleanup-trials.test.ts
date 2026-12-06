import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Activity, CleanupStatement, CleanupTrial, TableEffect } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { CleanupTrials, type CleanupDatabase } from "../src/designer/cleanup-trials.ts";

const NOW = "2026-12-06T10:00:00.000Z";
const SQL = "DELETE FROM orders WHERE reference = 'Oqas'";
const ADA = { source: "shop-db", statements: [SQL] };

/** The activity of the shop: the orders and the customers, with their counters. */
const activity = (orders: Partial<TableEffect>, customers: Partial<TableEffect> = {}): Activity =>
  new Map([
    ["public.customers", { inserted: 10, updated: 0, deleted: 0, ...customers }],
    ["public.orders", { inserted: 20, updated: 0, deleted: 0, ...orders }],
  ]);

/** A trial whose statement touched `rows` rows and did `effects` to the tables. */
const trialOf = (rows: number, effects: TableEffect[]): CleanupTrial => ({
  statements: [{ sql: SQL, kind: "delete", table: "public.orders", rows, shown: [] }],
  effects,
});
const removed = (deleted: number): TableEffect => ({ table: "public.orders", inserted: 0, updated: 0, deleted });

/** A database whose activity gives each reading in turn, and whose trials give each trial in turn; what it was asked is remembered. */
function shop(readings: readonly (Activity | Error)[], trials: readonly (CleanupTrial | Error)[]) {
  const asked: (readonly CleanupStatement[])[] = [];
  let read = 0;
  let tried = 0;
  const database: CleanupDatabase = {
    activity: async () => {
      const reading = readings[read++]!;
      if (reading instanceof Error) throw reading;
      return reading;
    },
    trial: async (statements) => {
      asked.push(statements);
      const trial = trials[tried++]!;
      if (trial instanceof Error) throw trial;
      return trial;
    },
  };
  return { database, asked, reads: () => read };
}

const trials = (database: CleanupDatabase, journal = new Journal()) =>
  new CleanupTrials(new Map([["shop-db", { database, variable: "SHOP_DB_URL" }]]), journal, () => new Date(NOW));
const tried = (cleanups: CleanupTrials, args: unknown, open: string | null = "place-order") => cleanups.tool(() => open ?? undefined).execute(args);

describe("the trials of a cleanup", () => {
  it("are offered only when a database may be cleaned", () => {
    assert.equal(new CleanupTrials(new Map(), new Journal(), () => new Date(NOW)).offered, false);
    assert.equal(trials(shop([], []).database).offered, true);
  });

  it("read the activity once before the first run, and keep a cleanup that removes what the test added", async () => {
    const { database, asked, reads } = shop([activity({}), activity({ inserted: 22 })], [trialOf(2, [removed(2)])]);
    const journal = new Journal();
    const cleanups = trials(database, journal);
    await cleanups.before("place-order");
    await cleanups.before("place-order");
    assert.equal(reads(), 1);
    assert.equal(
      await tried(cleanups, ADA),
      [
        "Tried on shop-db, then rolled back: nothing was kept.",
        "Statement 1, delete on public.orders: 2 rows.",
        "What it did to each table, cascades included: public.orders: 2 deleted.",
        "What the test wrote since before its first run: public.orders: 2 inserted.",
        "Check that these are only the rows the test created. If they are, call propose_test with cleanup: true: the harness then gives the post-script the test runs these statements with at its end. If not, correct the WHERE and try again.",
      ].join("\n"),
    );
    assert.deepEqual(asked, [[{ sql: SQL, kind: "delete", table: "public.orders" }]]);
    assert.deepEqual(cleanups.last("place-order"), { source: "shop-db", variable: "SHOP_DB_URL", statements: [SQL], trial: trialOf(2, [removed(2)]), at: NOW });
    assert.deepEqual(
      journal.entries().map(({ level, message }) => [level, message]),
      [["info", "The agent tried a cleanup of shop-db for the scenario place-order: public.orders: 2 deleted."]],
    );
  });

  it("take off what the trials before did, which the counters count though they were rolled back", async () => {
    // The first trial removed 3 orders; the counters then count 3 deletions more.
    const { database } = shop(
      [activity({}), activity({ inserted: 22 }), activity({ inserted: 22, deleted: 3 })],
      [trialOf(3, [removed(3)]), trialOf(2, [removed(2)])],
    );
    const cleanups = trials(database);
    await cleanups.before("place-order");
    assert.match(
      String(await tried(cleanups, ADA)),
      /\npublic\.orders: the cleanup removes 3 rows, and the test added 2: it takes rows the test did not create\.\n/,
    );
    assert.equal(cleanups.last("place-order"), undefined);
    assert.match(String(await tried(cleanups, ADA)), /\nWhat the test wrote since before its first run: public\.orders: 2 inserted\.\nCheck that/);
    assert.notEqual(cleanups.last("place-order"), undefined);
  });

  it("keep no cleanup that leaves rows the test created, or changes rows it did not, and say which", async () => {
    const cascade: TableEffect = { table: "public.customers", inserted: 0, updated: 2, deleted: 0 };
    const { database } = shop([activity({}), activity({ inserted: 22 }, { updated: 1 })], [trialOf(1, [cascade, removed(1)])]);
    const cleanups = trials(database);
    await cleanups.before("place-order");
    const told = String(await tried(cleanups, ADA));
    assert.match(told, /\nWhat it did to each table, cascades included: public\.customers: 2 updated, public\.orders: 1 deleted\.\n/);
    assert.match(told, /\npublic\.customers: the cleanup updates 2 rows, and the test changed 1: it changes rows the test did not\.\n/);
    assert.match(told, /\npublic\.orders: the test added 2 rows, and the cleanup removes 1: it leaves rows the test created\.\n/);
    assert.match(
      told,
      /\nCorrect the statements and try again: a cleanup is kept only when it removes what the test created, and nothing else\. If something else wrote/,
    );
    assert.equal(cleanups.last("place-order"), undefined);
  });

  it("tell a table the test wrote that the cleanup leaves, and one it did not write that the cleanup takes from", async () => {
    // The notes are a table the counters did not know before the test ran.
    const after = new Map([...activity({ inserted: 22 }), ["public.notes", { inserted: 1, updated: 0, deleted: 0 }]]);
    const trial: CleanupTrial = {
      statements: [{ sql: SQL, kind: "delete", table: "public.orders", rows: 2, shown: [{ id: "41" }, { id: "42" }] }],
      effects: [{ table: "public.customers", inserted: 0, updated: 0, deleted: 1 }, removed(2)],
    };
    const cleanups = trials(shop([activity({}), after], [trial]).database);
    await cleanups.before("place-order");
    const told = String(await tried(cleanups, ADA));
    assert.match(told, /\nStatement 1, delete on public\.orders: 2 rows, such as \[\{"id":"41"\},\{"id":"42"\}\]\.\n/);
    assert.match(
      told,
      /\npublic\.customers: the cleanup removes 1 rows, and the test added 0: it takes rows the test did not create\.\npublic\.notes: the test added 1 rows, and the cleanup removes 0: it leaves rows the test created\.\n/,
    );
  });

  it("keep a cleanup that touched rows when the activity could not be read before, and say so", async () => {
    const journal = new Journal();
    const { database } = shop([new Error("The database failed: ECONNREFUSED.")], [trialOf(1, [removed(1)])]);
    const cleanups = trials(database, journal);
    await cleanups.before("place-order");
    assert.match(
      String(await tried(cleanups, ADA)),
      /\nWhat the test wrote could not be read before it ran: nothing tells whether the cleanup removes only what it created\.\nCheck that/,
    );
    assert.notEqual(cleanups.last("place-order"), undefined);
    assert.equal(
      journal.entries()[0]?.message,
      "The activity of shop-db could not be read before the scenario place-order ran: The database failed: ECONNREFUSED.",
    );
  });

  it("keep no cleanup that touched no row", async () => {
    const { database } = shop([activity({}), activity({})], [trialOf(0, [])]);
    const cleanups = trials(database);
    await cleanups.before("place-order");
    assert.match(
      String(await tried(cleanups, ADA)),
      /: 0 rows\.\nNo table changed\.\nWhat the test wrote since before its first run: nothing\.\nNo statement touched a row: run the test first, then keep each WHERE to what it created\.$/,
    );
    assert.equal(cleanups.last("place-order"), undefined);
  });

  it("are refused with no scenario open, on another database, or with a statement refused, and say what the database answered", async () => {
    const { database, asked } = shop([activity({}), new Error("The database failed: 57P01.")], [new Error("The database failed: 55P03.")]);
    const cleanups = trials(database);
    assert.deepEqual(await tried(cleanups, ADA, null), { error: "No scenario is open: a cleanup is tried for the test of the scenario being written." });
    assert.deepEqual(await tried(cleanups, { ...ADA, source: "billing" }), { error: "The database billing may not be cleaned: give one of shop-db." });
    assert.deepEqual(await tried(cleanups, { source: "shop-db", statements: ["DELETE FROM orders WHERE id = 7", "TRUNCATE orders"] }), {
      error: "Statement 2: A statement of a cleanup is one DELETE FROM or UPDATE of one table.",
    });
    assert.equal(asked.length, 0);
    // Without a reading before, the trial alone fails; with one, reading again fails first.
    assert.deepEqual(await tried(cleanups, ADA), { error: "The database failed: 55P03. Nothing was kept." });
    await cleanups.before("place-order");
    assert.deepEqual(await tried(cleanups, ADA), { error: "The database failed: 57P01. Nothing was kept." });
  });
});
