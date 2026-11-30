/** A day of the week a schedule may run on, Monday first. */
export type ScheduleDay = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

/** The days of the week, Monday first, as a person reads them. */
export const SCHEDULE_DAYS: readonly ScheduleDay[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** When a schedule runs, in the time zone of the machine the instance runs on: every day, or one day of the week, at a time. */
export interface ScheduleTiming {
  /** The time of the day, as `HH:MM` on 24 hours. */
  readonly time: string;
  /** The day of the week; every day when left out. */
  readonly day?: ScheduleDay;
}

/**
 * What a schedule is asked to launch, and when: the tests of a campaign, against its environment, or files of tests of
 * the repository — every one when none is named — against an environment.
 */
export interface SchedulePlan {
  readonly name: string;
  readonly timing: ScheduleTiming;
  /** The campaign whose tests it launches; left out for one that launches files of tests. */
  readonly campaign?: string;
  /** The environment the tests run against: that of its campaign, for one that launches a campaign; the one the configuration declares when it declares only one, when left out. */
  readonly environment?: string;
  /** The files of tests, relative to the root of the test repository; every test when left out or empty. Left out for a campaign. */
  readonly paths?: readonly string[];
}

/** What came of the latest occurrence of a schedule: when it came, and why it launched nothing, when it did not. */
export interface ScheduleOccurrence {
  /** When it came, as an ISO 8601 date. */
  readonly at: string;
  /** Why it launched nothing — a session or a launch ran, the campaign was closed… —; left out when it launched. */
  readonly refusal?: string;
}

/** A schedule of the instance: active, it launches its tests at each of its occurrences; paused, it launches nothing. */
export interface Schedule extends SchedulePlan {
  readonly id: string;
  readonly active: boolean;
  /** When it was made, as an ISO 8601 date. */
  readonly createdAt: string;
  /** Its latest occurrence; left out until one came. */
  readonly last?: ScheduleOccurrence;
}

/** A schedule, with its next occurrence and the latest execution it launched, as the list of the schedules gives it. */
export interface ScheduleOverview extends Schedule {
  /** When it runs next, as an ISO 8601 date; left out while it is paused. */
  readonly next?: string;
  /** The latest of the executions it launched; left out while none was kept. */
  readonly lastExecution?: { readonly id: string; readonly ranAt: string; readonly failed: number; readonly total: number };
}

/** The schedules of the instance, the latest made first, as `GET /schedules` answers. */
export interface ScheduleList {
  readonly items: readonly ScheduleOverview[];
}
