import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { TestDecisionStore } from "../../src/reviews/test-decision-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: TestDecisionStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new TestDecisionStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

describe("the decisions of the review the store keeps", () => {
  it("are listed by test, each in place of the one before, with the reason of a test set aside and its version", async () => {
    assert.deepEqual(await store.list(), []);
    assert.equal(await store.set({ id: "b", status: "validated", at: "2026-11-27T10:00:00.000Z", version: 1 }), true);
    await store.set({
      id: "a",
      status: "set_aside",
      at: "2026-11-27T10:01:00.000Z",
      reason: "covered",
      coveredBy: "apps/shop/tests/x.spec.ts",
      note: "Same steps.",
      version: 1,
    });
    await store.set({ id: "c", status: "set_aside", at: "2026-11-27T10:02:00.000Z", reason: "out_of_scope", version: 1 });
    assert.deepEqual(await store.list(), [
      {
        id: "a",
        status: "set_aside",
        at: "2026-11-27T10:01:00.000Z",
        reason: "covered",
        coveredBy: "apps/shop/tests/x.spec.ts",
        note: "Same steps.",
        version: 1,
      },
      { id: "b", status: "validated", at: "2026-11-27T10:00:00.000Z", version: 1 },
      { id: "c", status: "set_aside", at: "2026-11-27T10:02:00.000Z", reason: "out_of_scope", version: 1 },
    ]);
    const correction = {
      id: "c",
      status: "in_correction",
      at: "2026-11-27T10:03:00.000Z",
      instruction: "Use the policy of Max.",
      session: "s1",
      version: 2,
    } as const;
    assert.equal(await store.set(correction), true);
    assert.deepEqual((await store.list())[2], correction);
    await store.set({ id: "a", status: "validated", at: "2026-11-27T11:00:00.000Z", version: 2 });
    assert.deepEqual((await store.list())[0], { id: "a", status: "validated", at: "2026-11-27T11:00:00.000Z", version: 2 });
  });

  it("keep a decision only from the version before it: a first one of a test decided already, or one after another kept since, is not kept", async () => {
    await store.set({ id: "a", status: "set_aside", at: "2026-11-27T10:01:00.000Z", reason: "wrong_level", version: 1 });
    assert.equal(await store.set({ id: "a", status: "validated", at: "2026-11-27T10:02:00.000Z", version: 1 }), false);
    assert.equal(await store.set({ id: "a", status: "validated", at: "2026-11-27T10:02:00.000Z", version: 3 }), false);
    assert.equal(await store.set({ id: "z", status: "validated", at: "2026-11-27T10:02:00.000Z", version: 2 }), false);
    assert.deepEqual(await store.list(), [{ id: "a", status: "set_aside", at: "2026-11-27T10:01:00.000Z", reason: "wrong_level", version: 1 }]);
  });

  it("forget the decision of a test of the version given, and leave the others", async () => {
    await store.set({ id: "a", status: "set_aside", at: "2026-11-27T10:01:00.000Z", reason: "wrong_level", version: 1 });
    await store.set({ id: "b", status: "validated", at: "2026-11-27T10:00:00.000Z", version: 1 });
    assert.equal(await store.drop("a", 2), false);
    assert.equal(await store.drop("a", 1), true);
    assert.equal(await store.drop("z", 1), false);
    assert.deepEqual(await store.list(), [{ id: "b", status: "validated", at: "2026-11-27T10:00:00.000Z", version: 1 }]);
  });
});
