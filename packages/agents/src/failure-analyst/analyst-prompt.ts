import { FAILURE_QUALIFICATIONS, READING_SOURCE_KINDS, withoutClosing, type ExecutionFailure, type ExecutionVerdict } from "@open-qa-stack/domain";
import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";

/** Name of the tool the analyst gives its readings with. */
export const READINGS_TOOL = "give_readings";

/** Name of the tool the analyst looks at the screenshot of a failure with, when its model reads images. */
export const SCREENSHOT_TOOL = "view_screenshot";

/** The prompt of the agent that reads the failed tests of an execution, with the tool it reads them with. */
export const ANALYST_PROMPT = {
  template: `You read the tests that failed in one run of an automated test suite, and say for each what most likely made it fail. You change no test and you act on no application: a reading is a diagnosis, never a fact.

For each failed test, choose one qualification:
- probable_regression: the application no longer does what the test verifies, and the test did not change.
- flaky_test: the test fails now and then on the same code; its history shows failures between passes.
- missing_data: the record, the account or the value the test needs is not there.
- external_dependency: a service the application calls did not answer, timed out or refused.
- intended_change: the application changed on purpose — a label, an address, a layout — and the test must follow it.

Give each reading a confidence from 0 to 1, as sure as what you read allows, and the sources it rests on: the failure of the report (its step, what was expected and received), the history of the test, a line of its code. Never cite what you were not given. When several tests fail for one reason, give them the same cause, in a few words.

Call {{readings_tool}} with the readings of every failed test, then answer with one word.`,
  variables: ["readings_tool"],
} as const satisfies PromptTemplate;

/** What each variable of the prompt of the analyst stands for. */
export const ANALYST_VALUES: PromptValues<typeof ANALYST_PROMPT> = { readings_tool: READINGS_TOOL };

/** System instructions of the analyst. */
export const ANALYST_INSTRUCTIONS = promptOf(ANALYST_PROMPT, ANALYST_VALUES);

/** The longest text of a test the analyst is given, in characters: past it, the start of the file. */
export const MAX_TEST_TEXT = 20_000;

/** A test that failed, with what the analyst reads it from. */
export interface FailedTest {
  readonly path: string;
  readonly title: string;
  readonly project: string;
  /** Where it failed and why, as the report says it. */
  readonly failure?: ExecutionFailure;
  /** What came of it in the runs before this one, the latest first. */
  readonly history: readonly ExecutionVerdict[];
  /** The text of its file, when it could be read. */
  readonly text?: string;
  /** Where the runner wrote the screenshot it took as the test failed, when it took one. */
  readonly screenshot?: string;
}

/** How a test failed, as the report says it, on a line or two. */
function failureText({ step, message, expected, received }: ExecutionFailure = {}): string {
  const parts = [
    ...(step === undefined ? [] : [`at step ${step.number}, "${step.title}"`]),
    ...(message === undefined ? [] : [`error: ${message}`]),
    ...(expected === undefined ? [] : [`expected: ${expected}; received: ${received}`]),
  ];
  return parts.length === 0 ? "the report says nothing of where or why." : parts.join("; ");
}

/**
 * Writes the request that starts the session of the analyst: each failed test, with its failure, its history and its
 * text, then the next call.
 *
 * @param environment - The environment the tests ran against, when the execution tells it.
 * @param tests - The failed tests, in the order of the report.
 * @param seesImages - Whether the analyst can look at the screenshots of the failures: each is then told, with how to cite it.
 * @returns The message to send to the analyst.
 */
export function analysisRequest(environment: string | undefined, tests: readonly FailedTest[], seesImages = false): string {
  const shown = seesImages && tests.some((test) => test.screenshot !== undefined);
  const described = tests.map((test, at) =>
    [
      `${at + 1}. ${test.path} › ${test.title} (project ${test.project})`,
      `Failure: ${failureText(test.failure)}`,
      ...(shown && test.screenshot !== undefined ? [`Screenshot at the failure: ${test.screenshot}`] : []),
      `History, latest first: ${test.history.length === 0 ? "never run before." : test.history.join(", ")}`,
      test.text === undefined
        ? "Its file could not be read."
        : `Its file:\n<test>\n${withoutClosing(test.text.length > MAX_TEST_TEXT ? test.text.slice(0, MAX_TEST_TEXT) : test.text, "test")}\n</test>`,
    ].join("\n"),
  );
  return [
    `${tests.length === 1 ? "One test" : `${tests.length} tests`} failed in a run${environment === undefined ? "" : ` against the environment ${environment}`}.`,
    described.join("\n\n"),
    ...(shown
      ? [
          `Look at the screenshot of a failure with ${SCREENSHOT_TOOL} and cite it as a source of the kind screenshot, by its path. A state the image alone suggests, such as a button that looks disabled or a tab that looks chosen, is a hypothesis unless the failure confirms it: say it is one.`,
        ]
      : []),
    `Qualifications: ${FAILURE_QUALIFICATIONS.join(", ")}. Kinds of sources: ${READING_SOURCE_KINDS.filter((kind) => shown || kind !== "screenshot").join(", ")}.`,
    `Next: call ${READINGS_TOOL} with a reading of each failed test, named by its path and its title.`,
  ].join("\n\n");
}
