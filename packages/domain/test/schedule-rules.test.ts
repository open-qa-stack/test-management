import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, it } from "vitest";
import { ScheduleRefusedError } from "../src/schedules/schedule-refused-error.ts";
import { nextOccurrence, schedulePlan } from "../src/schedules/schedule-rules.ts";
import { UnknownScheduleError } from "../src/schedules/unknown-schedule-error.ts";
import type { ScheduleDay } from "../src/schedules/schedule.ts";

// The schedules run in the time zone of the machine: these tests take one whose hour changes, whatever the machine.
const zone = process.env["TZ"];
beforeAll(() => {
  process.env["TZ"] = "Europe/Paris";
});
afterAll(() => {
  if (zone === undefined) delete process.env["TZ"];
  else process.env["TZ"] = zone;
});

/** The occurrences of a timing that come after a date, as local dates `YYYY-MM-DD HH:MM`. */
function occurrences(time: string, day: ScheduleDay | undefined, after: string, count: number): string[] {
  const dates: string[] = [];
  let at = new Date(after);
  for (let index = 0; index < count; index++) {
    at = nextOccurrence({ time, ...(day === undefined ? {} : { day }) }, at);
    const pad = (value: number): string => String(value).padStart(2, "0");
    dates.push(`${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`);
  }
  return dates;
}

describe("the occurrences of a schedule", () => {
  it("come every day at its time, from the same day when the time is still to come", () => {
    assert.deepEqual(occurrences("03:12", undefined, "2026-12-01T02:00:00+01:00", 3), ["2026-12-01 03:12", "2026-12-02 03:12", "2026-12-03 03:12"]);
    assert.deepEqual(occurrences("03:12", undefined, "2026-12-01T03:12:00+01:00", 1), ["2026-12-02 03:12"]);
  });

  it("come on its day of the week only, the next week when its time passed that day", () => {
    // 2026-11-30 is a Monday.
    assert.deepEqual(occurrences("05:00", "monday", "2026-11-30T06:00:00+01:00", 3), ["2026-12-07 05:00", "2026-12-14 05:00", "2026-12-21 05:00"]);
    assert.deepEqual(occurrences("05:00", "monday", "2026-11-30T04:00:00+01:00", 1), ["2026-11-30 05:00"]);
    assert.deepEqual(occurrences("23:30", "sunday", "2026-11-30T04:00:00+01:00", 1), ["2026-12-06 23:30"]);
  });

  it("keep their time of the day across a change of hour, and come an hour later when the change skips it", () => {
    // Clocks go forward on 2027-03-28 at 02:00, and back on 2026-10-25 at 03:00, in Paris.
    assert.deepEqual(occurrences("03:12", undefined, "2027-03-27T04:00:00+01:00", 2), ["2027-03-28 03:12", "2027-03-29 03:12"]);
    assert.deepEqual(occurrences("02:30", undefined, "2027-03-27T04:00:00+01:00", 2), ["2027-03-28 03:30", "2027-03-29 02:30"]);
    assert.deepEqual(occurrences("03:12", undefined, "2026-10-24T04:00:00+02:00", 2), ["2026-10-25 03:12", "2026-10-26 03:12"]);
    assert.deepEqual(occurrences("05:00", "monday", "2027-03-27T00:00:00+01:00", 2), ["2027-03-29 05:00", "2027-04-05 05:00"]);
  });

  it("come once at a time the change of hour repeats", () => {
    assert.deepEqual(occurrences("02:30", undefined, "2026-10-24T04:00:00+02:00", 2), ["2026-10-25 02:30", "2026-10-26 02:30"]);
  });
});

describe("what a schedule is asked to be", () => {
  const refused = (plan: Parameters<typeof schedulePlan>[0], message: RegExp): void =>
    assert.throws(
      () => schedulePlan(plan),
      (error: unknown) => error instanceof ScheduleRefusedError && message.test(error.message),
    );

  it("takes a name, a time on 24 hours, a day of the week, and a campaign or files of tests", () => {
    schedulePlan({ name: "Nightly", timing: { time: "00:00" } });
    schedulePlan({ name: "Monday", timing: { time: "23:59", day: "monday" }, environment: "staging", paths: ["a.spec.ts"] });
    schedulePlan({ name: "Release", timing: { time: "04:00" }, campaign: "c1", paths: [] });
  });

  it("refuses what is missing or wrong, and says what to correct", () => {
    refused({ name: " ", timing: { time: "03:00" } }, /needs a name/);
    refused({ name: "N", timing: { time: "24:00" } }, /24:00 is not a time of the day: write it as 03:12/);
    refused({ name: "N", timing: { time: "3:00" } }, /not a time of the day/);
    refused({ name: "N", timing: { time: "03:00", day: "someday" as ScheduleDay } }, /someday is not a day of the week: name one of monday, /);
    refused({ name: "N", timing: { time: "03:00" }, campaign: "c1", environment: "local" }, /against its environment/);
    refused({ name: "N", timing: { time: "03:00" }, campaign: "c1", paths: ["a.spec.ts"] }, /name no environment and no file/);
  });

  it("names a schedule the instance does not keep", () => {
    assert.equal(new UnknownScheduleError("s1").message, "The instance keeps no schedule s1.");
  });
});
