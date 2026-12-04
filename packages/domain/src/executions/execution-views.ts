import { reportEntries, type JsonAttachment, type JsonResult } from "../report/json-report.ts";
import { qaViews, type QaBlock, type QaView } from "../report/qa-view.ts";

/** A test of an execution in steps, as its report tells it, which the instance keeps with the execution. */
export interface ExecutionView {
  /** Its file, relative to the folder of the applications of the repository, as the report names it. */
  readonly file: string;
  readonly view: QaView;
}

/** A capture of a step the report holds itself rather than in a file: the instance writes it to a file once. */
export interface HeldCapture {
  /** The rank of its test among the views, from 0. */
  readonly test: number;
  /** Its name: the number of its step. */
  readonly name: string;
  readonly contentType: string;
  /** Its content, in base 64. */
  readonly body: string;
}

/** The tests of an execution in steps, with the captures their report holds itself. */
export interface ExecutionViews {
  readonly views: readonly ExecutionView[];
  readonly held: readonly HeldCapture[];
}

/**
 * Reads the tests of an execution in steps from the report its runner wrote, as a person checks a test, with the
 * captures of their steps the report holds itself, which have no file yet. The trace of a test is that of its latest
 * attempt that kept one.
 *
 * @param json - The text of the report, the JSON of the Playwright reporter.
 * @param blocks - The blocks of the repository, whose steps are told.
 * @returns Each test of the report, in its order, and the captures it holds; none for a report that cannot be read.
 */
export function executionViews(json: string, blocks: readonly QaBlock[] = []): ExecutionViews {
  const entries = reportEntries(json);
  const read = qaViews(json, blocks);
  if (entries === undefined || !("views" in read)) return { views: [], held: [] };
  const held = entries.flatMap(({ test }, rank) => {
    const names = new Set(
      read.views[rank]!.steps.flatMap((step) => (step.capture === undefined || step.capture.path !== undefined ? [] : [step.capture.name])),
    );
    return (test.results.at(-1)?.attachments ?? []).flatMap(({ name, contentType, body }) =>
      body === undefined || !names.has(name) ? [] : [{ test: rank, name, contentType: contentType ?? "application/octet-stream", body }],
    );
  });
  return { views: entries.map(({ file, test }, rank) => ({ file, view: tracedBy(read.views[rank]!, test.results) })), held };
}

/** A test in steps whose trace is that of the latest attempt that kept one in a file, which a retry without one does not hide. */
function tracedBy(view: QaView, attempts: readonly JsonResult[]): QaView {
  const trace = attempts.findLast((attempt) => attempt.attachments?.some(isTrace) === true)?.attachments?.find(isTrace)?.path;
  const { trace: _, ...details } = view.details;
  return { ...view, details: trace === undefined ? details : { ...details, trace } };
}

/** Whether an attachment is the trace the runner kept in a file. */
function isTrace(attachment: JsonAttachment): boolean {
  return attachment.name === "trace" && attachment.path !== undefined;
}

/**
 * Gives the captures of the steps of a test the files they were written to.
 *
 * @param view - The test in steps.
 * @param files - The file of each capture written, by its name.
 * @returns The test, each capture written with its file.
 */
export function capturedIn(view: QaView, files: ReadonlyMap<string, string>): QaView {
  return {
    ...view,
    steps: view.steps.map((step) => {
      const path = step.capture === undefined ? undefined : files.get(step.capture.name);
      return path === undefined ? step : { ...step, capture: { ...step.capture!, path } };
    }),
  };
}
