import { ScheduleRefusedError } from "./schedule-refused-error.ts";
import { SCHEDULE_DAYS, type SchedulePlan, type ScheduleTiming } from "./schedule.ts";

/** A time of the day on 24 hours, as `HH:MM`. */
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Checks what a schedule is asked to be: a name, a time of the day, a day of the week when one is named, and either a
 * campaign or files of tests.
 *
 * @throws {@link ScheduleRefusedError} naming what to correct.
 */
export function schedulePlan({ name, timing, campaign, environment, paths }: SchedulePlan): void {
  if (name.trim() === "") throw new ScheduleRefusedError("A schedule needs a name.");
  if (!TIME.test(timing.time)) throw new ScheduleRefusedError(`${timing.time} is not a time of the day: write it as 03:12, on 24 hours.`);
  if (timing.day !== undefined && !SCHEDULE_DAYS.includes(timing.day))
    throw new ScheduleRefusedError(`${timing.day} is not a day of the week: name one of ${SCHEDULE_DAYS.join(", ")}.`);
  if (campaign !== undefined && (environment !== undefined || (paths ?? []).length > 0))
    throw new ScheduleRefusedError("A schedule of a campaign runs its tests against its environment: name no environment and no file with it.");
}

/**
 * When a schedule runs next, in the time zone of the machine: the first of its times strictly after a date.
 *
 * @remarks
 * A time a change of hour skips, as 02:30 on the night clocks go forward, comes an hour later; a time it repeats comes
 * once, the first time.
 *
 * @param timing - When it runs.
 * @param after - The date it runs after.
 */
export function nextOccurrence({ time, day }: ScheduleTiming, after: Date): Date {
  const [hours, minutes] = time.split(":").map(Number) as [number, number];
  for (let days = 0; ; days++) {
    const candidate = new Date(after.getFullYear(), after.getMonth(), after.getDate() + days, hours, minutes);
    if (candidate > after && (day === undefined || SCHEDULE_DAYS[(candidate.getDay() + 6) % 7] === day)) return candidate;
  }
}
