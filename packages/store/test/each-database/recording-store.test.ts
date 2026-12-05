import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import type { Recording } from "@open-qa-stack/domain";
import { RecordingStore } from "../../src/browsing/recording-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: RecordingStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new RecordingStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

const QUOTE: Recording = {
  id: "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40",
  application: "shop",
  environment: "local",
  startedAt: "2026-12-05T01:00:00.000Z",
  stoppedAt: "2026-12-05T01:02:00.000Z",
  steps: [
    {
      number: 1,
      kind: "click",
      at: "2026-12-05T01:01:00.000Z",
      page: { url: "http://localhost:3000/", title: "Shop" },
      locator: 'page.getByRole("button", { name: "Ask", exact: true })',
      code: 'await page.getByRole("button", { name: "Ask", exact: true }).click();',
    },
  ],
};

describe("the recordings the store keeps", () => {
  it("are listed the latest started first, without their steps, and each read whole", async () => {
    assert.deepEqual(await store.list(), []);
    await store.add(QUOTE);
    const later = { ...QUOTE, id: "5d2a9e1f-7c3b-4a8e-b6d0-1f9e2c4a7b35", startedAt: "2026-12-05T02:00:00.000Z", steps: [] };
    await store.add(later);
    assert.deepEqual(await store.list(), [
      { id: later.id, application: "shop", environment: "local", startedAt: later.startedAt, stoppedAt: later.stoppedAt, stepCount: 0 },
      { id: QUOTE.id, application: "shop", environment: "local", startedAt: QUOTE.startedAt, stoppedAt: QUOTE.stoppedAt, stepCount: 1 },
    ]);
    assert.deepEqual(await store.get(QUOTE.id), QUOTE);
    assert.equal(await store.get("unknown"), undefined);
  });

  it("have their steps replaced, a recording unknown left alone", async () => {
    await store.add(QUOTE);
    const marked = [{ ...QUOTE.steps[0]!, mark: { kind: "varied" as const } }];
    await store.replaceSteps(QUOTE.id, marked);
    await store.replaceSteps("unknown", []);
    assert.deepEqual(await store.get(QUOTE.id), { ...QUOTE, steps: marked });
    assert.equal(await store.get("unknown"), undefined);
  });
});
