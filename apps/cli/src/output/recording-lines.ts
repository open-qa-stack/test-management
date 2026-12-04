import type { Recording, RecordingSummary } from "@open-qa-stack/domain";

/** @returns The line of a recording: its identifier, its application and environment, when it ran, and how many steps it kept. */
export function recordingLine(recording: RecordingSummary): string {
  const { id, application, environment, startedAt, stoppedAt, stepCount } = recording;
  return `${id}  ${application} in ${environment}  ${startedAt} to ${stoppedAt}  ${stepCount} ${stepCount === 1 ? "step" : "steps"}`;
}

/** @returns The lines of a recording with its steps: each with its number, the page it was on, and the code a test writes for it. */
export function recordingLines(recording: Recording): string[] {
  const { steps, ...summary } = recording;
  return [
    recordingLine({ ...summary, stepCount: steps.length }),
    ...steps.flatMap(({ number, page, code }) => [`  ${number}. ${page.title || page.url}`, ...code.split("\n").map((line) => `     ${line}`)]),
  ];
}
