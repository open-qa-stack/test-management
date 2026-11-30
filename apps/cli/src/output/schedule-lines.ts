import type { Schedule, ScheduleOverview } from "@open-qa-stack/domain";

/**
 * @param schedule - A schedule.
 * @returns The line that names it, when it runs, what it launches and whether it is paused.
 */
export function scheduleLine({ id, name, timing, campaign, environment, paths, active }: Schedule): string {
  const when = `${timing.day ?? "every day"} ${timing.time}`;
  const what =
    campaign === undefined
      ? `${paths === undefined ? "every test" : paths.join(", ")}${environment === undefined ? "" : ` on ${environment}`}`
      : `campaign ${campaign}`;
  return `${id}  ${name}  ${when}  ${what}  ${active ? "active" : "paused"}`;
}

/**
 * @param overview - A schedule with its next occurrence and the latest execution it launched.
 * @returns Its line, followed by when it runs next, then the lines of its latest occurrence and its latest execution.
 */
export function overviewLines(overview: ScheduleOverview): string[] {
  const { next, last, lastExecution } = overview;
  return [
    `${scheduleLine(overview)}${next === undefined ? "" : `, next at ${next}`}`,
    ...(last?.refusal === undefined ? [] : [`  launched nothing at ${last.at}: ${last.refusal}`]),
    ...(lastExecution === undefined
      ? []
      : [`  latest execution ${lastExecution.id} at ${lastExecution.ranAt}: ${lastExecution.failed} of ${lastExecution.total} tests failed`]),
  ];
}
