import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import { ScheduleRefusedError, SCHEDULE_DAYS, UnknownScheduleError } from "@open-qa-stack/domain";
import type { Schedules } from "@open-qa-stack/engine";
import { expectedProblem } from "../src/problems/expected-problem.ts";
import { MAX_SCHEDULE_NAME_LENGTH, schedulePlanOf } from "../src/schedules/schedule-plan.ts";
import { SchedulePlanPipe } from "../src/schedules/schedule-plan.pipe.ts";
import { SchedulesLifecycle } from "../src/schedules/schedules-lifecycle.ts";
import { SessionError } from "../src/sessions/session-error.ts";
import { CapturedLogger } from "./support/captured-logger.ts";

/** What a reading raised, which must be a refusal of the request. */
function refusalOf(action: () => unknown): SessionError {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof SessionError);
    return error;
  }
  assert.fail("The reading was not refused.");
}

describe("a plan of a schedule", () => {
  it("names the schedule and when it runs, with the campaign it launches or its files and environment, when they are given", () => {
    assert.deepEqual(schedulePlanOf({ name: " Nightly ", timing: { time: "03:12" } }), { name: "Nightly", timing: { time: "03:12" } });
    assert.deepEqual(schedulePlanOf({ name: "Monday", timing: { time: "05:00", day: "monday" }, environment: "staging", paths: ["a.spec.ts"] }), {
      name: "Monday",
      timing: { time: "05:00", day: "monday" },
      environment: "staging",
      paths: ["a.spec.ts"],
    });
    assert.deepEqual(new SchedulePlanPipe().transform({ name: "R", timing: { time: "04:00" }, campaign: "c1" }), {
      name: "R",
      timing: { time: "04:00" },
      campaign: "c1",
    });
  });

  const NAME = `name must be a text that is not empty, does not start with -- and is at most ${MAX_SCHEDULE_NAME_LENGTH} characters long.`;
  const TIMING = `timing must be an object of a time, such as {"time": "03:12"}, and of a day of the week when it runs on one only: ${SCHEDULE_DAYS.join(", ")}.`;
  for (const [body, message] of [
    [[], "The body must be a JSON object."],
    [{ timing: { time: "03:00" } }, NAME],
    [{ name: "--x", timing: { time: "03:00" } }, NAME],
    [{ name: "x".repeat(MAX_SCHEDULE_NAME_LENGTH + 1), timing: { time: "03:00" } }, NAME],
    [{ name: "N" }, TIMING],
    [{ name: "N", timing: "03:00" }, TIMING],
    [{ name: "N", timing: { time: 3 } }, TIMING],
    [{ name: "N", timing: { time: "03:00", every: "day" } }, TIMING],
    [{ name: "N", timing: { time: "03:00", day: "someday" } }, TIMING],
    [{ name: "N", timing: { time: "03:00", day: 1 } }, TIMING],
    [{ name: "N", timing: { time: "03:00" }, campaign: " " }, "campaign must be the identifier of a campaign when it is given."],
    [{ name: "N", timing: { time: "03:00" }, environment: "--x" }, "environment must be a text that is not empty and does not start with -- when it is given."],
    [{ name: "N", timing: { time: "03:00" }, paths: ["../a.spec.ts"] }, /^paths must be a list of at most/],
    [{ name: "N", timing: { time: "03:00" }, tags: [] }, "tags is not a field of a plan of a schedule."],
  ] as const) {
    it(`is refused, naming what is at fault, when it is ${JSON.stringify(body).slice(0, 60)}`, () => {
      const refusal = refusalOf(() => schedulePlanOf(body));
      assert.equal(refusal.failure, "invalid_request");
      if (typeof message === "string") assert.equal(refusal.message, message);
      else assert.match(refusal.message, message);
    });
  }
});

describe("the problems of the schedules", () => {
  it("are unknown_schedule, with where to find them, and schedule_refused, with what the operation said", () => {
    const unknown = expectedProblem(new UnknownScheduleError("s1"));
    assert.deepEqual(
      [unknown?.status, unknown?.code, unknown?.detail],
      [404, "unknown_schedule", "The instance keeps no schedule s1. List the schedules it keeps with GET /schedules."],
    );
    const refused = expectedProblem(new ScheduleRefusedError("No."));
    assert.deepEqual([refused?.status, refused?.code, refused?.detail], [422, "schedule_refused", "No."]);
  });
});

describe("the scheduler of the API", () => {
  it("starts with it, says why when it cannot, and stops with it", async () => {
    const logger = new CapturedLogger();
    let stopped = false;
    const lifecycle = (start: () => Promise<void>) => new SchedulesLifecycle({ start, stop: () => void (stopped = true) } as unknown as Schedules);
    Logger.overrideLogger(logger);
    try {
      await lifecycle(() => Promise.resolve()).onApplicationBootstrap();
      await lifecycle(() => Promise.reject(new Error("The database is down."))).onApplicationBootstrap();
      await lifecycle(() => Promise.reject("lost")).onApplicationBootstrap();
    } finally {
      Logger.overrideLogger(false);
    }
    assert.deepEqual(
      logger.lines.map((line) => line.replace(/ Schedules$/, "")),
      [
        "warn The schedules are not started, and will be when the API starts again: The database is down.",
        "warn The schedules are not started, and will be when the API starts again: lost",
      ],
    );
    lifecycle(() => Promise.resolve()).onModuleDestroy();
    assert.equal(stopped, true);
  });
});
