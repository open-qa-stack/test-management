import assert from "node:assert/strict";
import {
  LaunchRefusedError,
  ScheduleRefusedError,
  UnknownScheduleError,
  type Campaign,
  type ConfigurationRevision,
  type LaunchRequest,
  type TestLaunch,
} from "@open-qa-stack/domain";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, vi } from "vitest";
import { Schedules } from "../src/index.ts";
import { MemoryCampaignStore } from "./support/memory-campaign-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";
import { MemoryScheduleStore } from "./support/memory-schedule-store.ts";
import { RecordingLogger } from "./support/recording-logger.ts";

// The schedules run in the time zone of the machine: these tests take one, whatever the machine.
const zone = process.env["TZ"];
beforeAll(() => {
  process.env["TZ"] = "Europe/Paris";
});
afterAll(() => {
  if (zone === undefined) delete process.env["TZ"];
  else process.env["TZ"] = zone;
});

/** Monday 30 November 2026, 02:00 in Paris. */
const NOW = new Date("2026-11-30T02:00:00+01:00");
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

/** The configuration in force, which declares two environments. */
const REVISION = { document: { applications: [{ environments: [{ name: "local" }, { name: "staging" }] }] } } as unknown as ConfigurationRevision;

const RELEASE: Campaign = { id: "c1", name: "Release", environment: "staging", status: "ready", createdAt: NOW.toISOString(), tests: [] };

/** The schedules of an instance whose launches are recorded, and refused while `busy` says why; `null` for an instance with no configuration. */
async function schedulesOf(revision: ConfigurationRevision | null = REVISION) {
  const store = new MemoryScheduleStore();
  const executions = new MemoryExecutionStore();
  const campaigns = new MemoryCampaignStore();
  await campaigns.add(RELEASE);
  await campaigns.add({ ...RELEASE, id: "c2", name: "Old", status: "closed" });
  const logger = new RecordingLogger();
  const launched: unknown[] = [];
  const state: { busy?: string } = {};
  const launch = (what: unknown): Promise<TestLaunch> => {
    if (state.busy !== undefined) return Promise.reject(new LaunchRefusedError(state.busy));
    launched.push(what);
    return Promise.resolve({ startedAt: new Date().toISOString(), environment: "local", paths: [] });
  };
  const schedules = new Schedules({
    store,
    executions,
    campaigns,
    configuration: { inForce: () => Promise.resolve(revision ?? undefined) },
    launcher: { launch: (request: LaunchRequest) => launch(request) },
    campaignLauncher: { launch: (id, only, schedule) => launch({ campaign: id, only, schedule }) },
    logger,
  });
  return { schedules, store, executions, logger, launched, state };
}

const refused = (message: RegExp) => (error: unknown) => error instanceof ScheduleRefusedError && message.test(error.message);

describe("a schedule", () => {
  it("is made active, with what it launches, and refused when it names a campaign unknown or closed, or an environment not declared", async () => {
    const { schedules } = await schedulesOf();
    const made = await schedules.plan({ name: " Nightly ", timing: { time: "03:12" }, environment: "local", paths: [] });
    assert.match(made.id, /^[0-9a-f-]{36}$/);
    assert.deepEqual(made, { id: made.id, name: "Nightly", timing: { time: "03:12" }, environment: "local", active: true, createdAt: NOW.toISOString() });
    const files = await schedules.plan({ name: "Orders", timing: { time: "05:00", day: "monday" }, paths: ["a.spec.ts"] });
    assert.deepEqual(files.paths, ["a.spec.ts"]);
    assert.equal((await schedules.plan({ name: "Release", timing: { time: "04:00" }, campaign: "c1" })).campaign, "c1");
    await assert.rejects(schedules.plan({ name: "N", timing: { time: "25:00" } }), refused(/not a time of the day/));
    await assert.rejects(schedules.plan({ name: "N", timing: { time: "03:00" }, campaign: "c9" }), refused(/keeps no campaign c9/));
    await assert.rejects(schedules.plan({ name: "N", timing: { time: "03:00" }, campaign: "c2" }), refused(/The campaign Old is closed/));
    await assert.rejects(
      schedules.plan({ name: "N", timing: { time: "03:00" }, environment: "prod" }),
      refused(/The environment prod is not declared: the configuration declares local, staging\.$/),
    );
  });

  it("takes any environment while the instance has no configuration: its launch says what is missing", async () => {
    const { schedules } = await schedulesOf(null);
    assert.equal((await schedules.plan({ name: "N", timing: { time: "03:00" }, environment: "prod" })).environment, "prod");
  });

  it("launches its files of tests at each of its occurrences once the scheduler started, and keeps the latest", async () => {
    const { schedules, launched, store } = await schedulesOf();
    const { id } = await schedules.plan({ name: "Nightly", timing: { time: "03:12" }, environment: "local", paths: ["a.spec.ts"] });
    await vi.advanceTimersByTimeAsync(2 * 60 * MINUTE);
    assert.deepEqual(launched, [], "nothing runs before the scheduler starts");
    await schedules.start();
    await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
    assert.deepEqual(launched, [{ paths: ["a.spec.ts"], schedule: id, environment: "local" }]);
    assert.deepEqual((await store.get(id))?.last, { at: new Date("2026-12-01T03:12:00+01:00").toISOString() });
    await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
    assert.equal(launched.length, 2);
    schedules.stop();
    await vi.advanceTimersByTimeAsync(48 * 60 * MINUTE);
    assert.equal(launched.length, 2, "a scheduler stopped launches nothing");
  });

  it("launches every test, against the only environment declared, when it names neither", async () => {
    const { schedules, launched } = await schedulesOf();
    await schedules.start();
    const { id } = await schedules.plan({ name: "All", timing: { time: "02:30" } });
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(launched, [{ paths: [], schedule: id }]);
  });

  it("launches the tests of its campaign, for the campaign and from the schedule", async () => {
    const { schedules, launched } = await schedulesOf();
    await schedules.start();
    const { id } = await schedules.plan({ name: "Release", timing: { time: "02:30" }, campaign: "c1" });
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(launched, [{ campaign: "c1", only: undefined, schedule: id }]);
  });

  it("launches nothing at an occurrence that is refused, keeps why, and waits for the next", async () => {
    const { schedules, launched, store, state } = await schedulesOf();
    await schedules.start();
    const { id } = await schedules.plan({ name: "Nightly", timing: { time: "02:30" } });
    state.busy = "A session runs its tests: launch these once it ended.";
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(launched, []);
    assert.deepEqual((await store.get(id))?.last, { at: new Date("2026-11-30T02:30:00+01:00").toISOString(), refusal: state.busy });
    delete state.busy;
    await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
    assert.equal(launched.length, 1);
    assert.deepEqual((await store.get(id))?.last, { at: new Date("2026-12-01T02:30:00+01:00").toISOString() });
  });

  it("launches nothing while paused, and once resumed waits for its next occurrence without making up for those that passed", async () => {
    const { schedules, launched } = await schedulesOf();
    await schedules.start();
    const { id } = await schedules.plan({ name: "Nightly", timing: { time: "02:30" } });
    assert.equal((await schedules.pause(id)).active, false);
    await vi.advanceTimersByTimeAsync(2 * 24 * 60 * MINUTE);
    assert.deepEqual(launched, []);
    assert.equal((await schedules.resume(id)).active, true);
    await vi.advanceTimersByTimeAsync(MINUTE);
    assert.deepEqual(launched, [], "the occurrences that passed while it was paused are not made up for");
    await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
    assert.equal(launched.length, 1);
  });

  it("is waited for again when the scheduler starts, while it is active", async () => {
    const { schedules, launched } = await schedulesOf();
    const active = await schedules.plan({ name: "Active", timing: { time: "02:30" } });
    const paused = await schedules.plan({ name: "Paused", timing: { time: "02:30" } });
    await schedules.pause(paused.id);
    await schedules.resume(paused.id).then(() => schedules.pause(paused.id));
    await schedules.start();
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(launched, [{ paths: [], schedule: active.id }]);
  });

  it("launches nothing once removed, and the instance no longer keeps it", async () => {
    const { schedules, launched } = await schedulesOf();
    await schedules.start();
    const { id } = await schedules.plan({ name: "Nightly", timing: { time: "02:30" } });
    await schedules.remove(id);
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(launched, []);
    assert.deepEqual(await schedules.list(), []);
    for (const gesture of [schedules.pause(id), schedules.resume(id), schedules.remove(id)])
      await assert.rejects(gesture, (error: unknown) => error instanceof UnknownScheduleError && error.message === `The instance keeps no schedule ${id}.`);
  });

  it("is listed with its next occurrence while active, and the latest execution it launched", async () => {
    const { schedules, executions } = await schedulesOf();
    const nightly = await schedules.plan({ name: "Nightly", timing: { time: "03:12" } });
    const paused = await schedules.plan({ name: "Monday", timing: { time: "05:00", day: "monday" } });
    await schedules.pause(paused.id);
    const result = { path: "a.spec.ts", project: "chromium", durationMs: 1 };
    await executions.add({
      id: "e1",
      origin: "schedule",
      scheduleId: nightly.id,
      ranAt: "2026-11-29T02:12:00.000Z",
      report: "r.json",
      results: [
        { ...result, title: "A", verdict: "passed" },
        { ...result, title: "B", verdict: "failed" },
      ],
    });
    assert.deepEqual(await schedules.list(), [
      { ...paused, active: false },
      {
        ...nightly,
        next: new Date("2026-11-30T03:12:00+01:00").toISOString(),
        lastExecution: { id: "e1", ranAt: "2026-11-29T02:12:00.000Z", failed: 1, total: 2 },
      },
    ]);
  });

  it("says in the log an occurrence it cannot keep, and still waits for the next", async () => {
    const { schedules, launched, store, logger } = await schedulesOf();
    await schedules.start();
    await schedules.plan({ name: "Nightly", timing: { time: "02:30" } });
    const occurred = vi.spyOn(store, "occurred").mockRejectedValueOnce(new Error("The database is gone."));
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.deepEqual(logger.lines, [
      `warn The occurrence of the schedule Nightly at ${new Date("2026-11-30T02:30:00+01:00").toISOString()} is not kept: The database is gone.`,
    ]);
    occurred.mockRejectedValueOnce("gone");
    await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
    assert.equal(launched.length, 2);
    assert.match(logger.lines[1]!, /is not kept: gone$/);
  });

  it("keeps a refusal that is no error as it is said", async () => {
    const store = new MemoryScheduleStore();
    const failing = new Schedules({
      store,
      executions: new MemoryExecutionStore(),
      campaigns: new MemoryCampaignStore(),
      configuration: { inForce: () => Promise.resolve(undefined) },
      launcher: { launch: () => Promise.reject("refused") },
      campaignLauncher: { launch: () => Promise.reject("refused") },
      logger: new RecordingLogger(),
      now: () => new Date(),
    });
    await failing.start();
    const { id } = await failing.plan({ name: "Nightly", timing: { time: "02:30" } });
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    assert.equal((await store.get(id))?.last?.refusal, "refused");
  });
});
