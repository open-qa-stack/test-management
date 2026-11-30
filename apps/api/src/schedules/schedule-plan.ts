import { isRecord, SCHEDULE_DAYS, type ScheduleDay } from "@open-qa-stack/domain";
import { launchRequestOf } from "../sessions/launch-request.ts";
import { requestBody } from "../sessions/request-body.ts";
import { SessionError } from "../sessions/session-error.ts";
import type { SchedulePlan, ScheduleTiming } from "@open-qa-stack/domain/sessions";

/** The fields a client may send; the type keeps the list to those of a plan. */
const FIELDS = ["name", "timing", "campaign", "environment", "paths"] as const satisfies readonly (keyof SchedulePlan)[];

/** Longest name of a schedule, in characters. */
export const MAX_SCHEDULE_NAME_LENGTH = 200;

/** Whether a value is a text that holds more than spaces and that a command line cannot take for one of its options. */
function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !value.startsWith("--");
}

/** Reads when a schedule runs: a time of the day, and a day of the week when one is named. */
function timingOf(timing: unknown): ScheduleTiming {
  const refused = `timing must be an object of a time, such as {"time": "03:12"}, and of a day of the week when it runs on one only: ${SCHEDULE_DAYS.join(", ")}.`;
  if (!isRecord(timing) || typeof timing["time"] !== "string" || Object.keys(timing).some((key) => key !== "time" && key !== "day"))
    throw new SessionError("invalid_request", refused);
  const { time, day } = timing;
  if (day !== undefined && (typeof day !== "string" || !SCHEDULE_DAYS.includes(day as ScheduleDay))) throw new SessionError("invalid_request", refused);
  return { time, ...(day === undefined ? {} : { day: day as ScheduleDay }) };
}

/**
 * Reads the body of a request to make a schedule.
 *
 * @param body - The body, as the client sent it.
 * @returns The plan: its name, when it runs, and what it launches.
 * @throws {@link SessionError} `invalid_request` naming the field at fault: a body that is no JSON object, a field that
 * is none of a plan, `name` that is not a text of at most {@link MAX_SCHEDULE_NAME_LENGTH} characters, `timing` that is
 * not a time with a day of the week, `campaign` that is not a text, `paths` and `environment` as a launch takes them.
 */
export function schedulePlanOf(body: unknown): SchedulePlan {
  const { name, timing, campaign, environment, paths } = requestBody(body, FIELDS, "a plan of a schedule");
  if (!isText(name) || name.length > MAX_SCHEDULE_NAME_LENGTH)
    throw new SessionError(
      "invalid_request",
      `name must be a text that is not empty, does not start with -- and is at most ${MAX_SCHEDULE_NAME_LENGTH} characters long.`,
    );
  if (campaign !== undefined && !isText(campaign)) throw new SessionError("invalid_request", "campaign must be the identifier of a campaign when it is given.");
  return {
    name: name.trim(),
    timing: timingOf(timing),
    ...(campaign === undefined ? {} : { campaign }),
    ...launchRequestOf({ ...(paths === undefined ? {} : { paths }), ...(environment === undefined ? {} : { environment }) }),
  };
}
