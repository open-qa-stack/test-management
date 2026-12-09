import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import type { DataRecord } from "@open-qa-stack/domain";
import { DataRecordStore } from "../../src/test-data/data-record-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: DataRecordStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new DataRecordStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

/** A customer the application held, which two tests read. */
const READ: DataRecord = {
  application: "ledger",
  collection: "customers",
  identifier: "c1",
  state: "native",
  users: [
    { scenario: "read-customer", title: "Read a customer" },
    { scenario: "list-orders", title: "List the orders of a customer" },
  ],
  seenAt: "2026-12-09T10:00:00.000Z",
};

describe("the records the store keeps of the agents' calls", () => {
  it("are none at first, then those kept, by application, collection and identifier", async () => {
    assert.deepEqual(await store.records(), []);
    await store.keep([]);
    const made: DataRecord = { ...READ, collection: "accounts", identifier: "a7", state: "created", changedBy: "POST /accounts", users: [] };
    await store.keep([READ, made]);
    assert.deepEqual(await store.records(), [made, READ]);
  });

  it("keeps a record in place of the one kept under the same application, collection and identifier", async () => {
    await store.keep([READ, { ...READ, application: "desk" }]);
    const changed: DataRecord = { ...READ, state: "changed", changedBy: "PATCH /customers/c1", users: [], seenAt: "2026-12-09T11:00:00.000Z" };
    await store.keep([changed]);
    assert.deepEqual(await store.records(), [{ ...READ, application: "desk" }, changed]);
  });
});
