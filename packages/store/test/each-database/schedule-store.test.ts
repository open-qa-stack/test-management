import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { ScheduleStore } from "../../src/schedules/schedule-store.ts";
import { at } from "../support/at.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";
import type { Schedule } from "@open-qa-stack/domain";

const engine = engineUnderTest();

let database: SessionDatabase;
let store: ScheduleStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engine);
  store = new ScheduleStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

const nightly: Schedule = { id: "s1", name: "Nightly", timing: { time: "03:12" }, active: true, createdAt: at(1) };

describe("the schedules the store keeps", () => {
  it("gives back a schedule as it was made, the latest made first, and none for an identifier it does not keep", async () => {
    const weekly: Schedule = {
      id: "s2",
      name: "Monday",
      timing: { time: "05:00", day: "monday" },
      environment: "staging",
      paths: ["apps/orders.spec.ts"],
      active: false,
      createdAt: at(2),
    };
    const ofCampaign: Schedule = { id: "s3", name: "Release", timing: { time: "04:00" }, campaign: "c1", active: true, createdAt: at(3) };
    await store.add(nightly);
    await store.add(weekly);
    await store.add(ofCampaign);
    assert.deepEqual(await store.get("s2"), weekly);
    assert.deepEqual(await store.list(), [ofCampaign, weekly, nightly]);
    assert.equal(await store.get("s4"), undefined);
  });

  it("pauses a schedule and makes it active again", async () => {
    await store.add(nightly);
    await store.activate("s1", false);
    assert.equal((await store.get("s1"))?.active, false);
    await store.activate("s1", true);
    assert.equal((await store.get("s1"))?.active, true);
  });

  it("keeps the latest occurrence of a schedule in place of the one before, with why it launched nothing", async () => {
    await store.add(nightly);
    await store.occurred("s1", { at: at(10), refusal: "A session runs." });
    assert.deepEqual((await store.get("s1"))?.last, { at: at(10), refusal: "A session runs." });
    await store.occurred("s1", { at: at(20) });
    assert.deepEqual((await store.get("s1"))?.last, { at: at(20) });
  });

  it("forgets a schedule it removes", async () => {
    await store.add(nightly);
    await store.remove("s1");
    assert.deepEqual(await store.list(), []);
  });
});
