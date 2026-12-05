import type { RecordedStep, Recording, RecordingSummary } from "@open-qa-stack/domain";

/** @returns What a step is marked, after the page it was on: a secret and its variable, or data to vary; nothing without a mark. */
function markOf({ mark }: RecordedStep): string {
  if (mark === undefined) return "";
  return mark.kind === "secret" ? `  [secret ${mark.variable}]` : "  [varied]";
}

/** @returns The line of a recording: its identifier, its application and environment, when it ran, and how many steps it kept. */
export function recordingLine(recording: RecordingSummary): string {
  const { id, application, environment, startedAt, stoppedAt, stepCount } = recording;
  return `${id}  ${application} in ${environment}  ${startedAt} to ${stoppedAt}  ${stepCount} ${stepCount === 1 ? "step" : "steps"}`;
}

/** @returns The lines of a recording with its steps: each with its number, the page it was on, its mark, and the code a test writes for it. */
export function recordingLines(recording: Recording): string[] {
  const { steps, ...summary } = recording;
  return [
    recordingLine({ ...summary, stepCount: steps.length }),
    ...steps.flatMap((step) => [
      `  ${step.number}. ${step.page.title || step.page.url}${markOf(step)}`,
      ...step.code.split("\n").map((line) => `     ${line}`),
    ]),
  ];
}
