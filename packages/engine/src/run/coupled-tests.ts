import { isApiTest, type DesignedTest } from "@open-qa-stack/agents";
import type { TestVerdict } from "@open-qa-stack/domain";

/**
 * A test that failed when the whole suite ran, after tests that change the data: one the design wrote, which passed
 * alone, or one the repository already had, which passed when the suite ran without the tests of the run.
 */
export interface CoupledTest {
  /** Its path, relative to the root of the test repository. */
  readonly path: string;
  /** How it failed in the suite. */
  readonly reason: string;
  /** Whether the repository had it before the run, whose tests broke it. */
  readonly earlier?: true;
}

/** The mark of a failure of the comparison of a screen with its reference, in the reason the runner gives. */
const SCREENSHOT_FAILURE = "toHaveScreenshot";

/**
 * The tests of a design that passed when they were written, alone, and failed when the whole suite ran, in its
 * order: they depend on data the other tests change.
 *
 * @remarks
 * A verdict is a test's by its identifier, which holds the file of the test, as the runner names it from its
 * folder of tests, then its line: `project › file:line › titles`. A test with several failed cases gives their
 * reasons together.
 *
 * @param designed - The tests of the design.
 * @param verdicts - The verdicts of the run of the suite.
 * @returns Them, in the order of the design.
 */
export function coupledTests(designed: readonly DesignedTest[], verdicts: readonly TestVerdict[]): CoupledTest[] {
  return failedTests(
    designed.filter(({ verdict }) => verdict === "passed").map(({ path }) => path),
    verdicts,
  );
}

/**
 * The tests of these paths that failed in a run of the suite, with the reasons of their failed cases.
 *
 * @param paths - The paths of the tests, relative to the root of the test repository.
 * @param verdicts - The verdicts of the run.
 * @returns Them, in the order of the paths.
 */
export function failedTests(paths: readonly string[], verdicts: readonly TestVerdict[]): CoupledTest[] {
  return paths.flatMap((path) => {
    const failed = verdicts.filter((test) => test.verdict === "failed" && isOf(test.id, path));
    return failed.length === 0 ? [] : [{ path, reason: failed.map((test) => test.reason).join(" ") }];
  });
}

/**
 * The tests the repository already had that the tests of the run broke: they failed in the suite, and passed when it
 * ran without the tests of the run.
 *
 * @param failed - The tests the repository already had that failed in the suite.
 * @param without - The verdicts of the suite run without the tests of the run.
 * @returns Them, marked as the repository's, in their order.
 */
export function brokenTests(failed: readonly CoupledTest[], without: readonly TestVerdict[]): CoupledTest[] {
  return failed.flatMap((test) =>
    without.some((verdict) => verdict.verdict === "passed" && isOf(verdict.id, test.path)) && failedTests([test.path], without).length === 0
      ? [{ ...test, earlier: true as const }]
      : [],
  );
}

/**
 * What a design that repairs coupled tests is asked: the brief of the agent that plans, which asks for their repair.
 *
 * @remarks
 * A test that compares a screen is told to mask only what changes, and to have data of its own when other tests add
 * rows to what it shows: a mask as wide as a table would leave nothing to compare.
 *
 * @param coupled - The tests to repair.
 * @returns The brief.
 */
export function coupledBrief(coupled: readonly CoupledTest[]): string {
  const designed = coupled.filter((test) => test.earlier !== true).map(({ path }) => path);
  const earlier = coupled.filter((test) => test.earlier === true).map(({ path }) => path);
  return [
    designed.length === 0
      ? undefined
      : `Repair the tests ${designed.join(", ")}: each passed alone when it was written, and failed when the whole suite ran, after the tests that change the data.`,
    earlier.length === 0
      ? undefined
      : `Repair the tests ${earlier.join(", ")}, which the repository had: each passed when the suite ran without the tests this design added, and failed after them, which change data it relies on. Repair whichever test is at fault: the new one, with data of its own or a last step that puts back what it changed, or the earlier one, with data of its own.`,
    coupled.some(({ reason }) => reason.includes(SCREENSHOT_FAILURE))
      ? "A test that compares a screen masks only the values that change, each by its element, never a whole table or page, and never raises the tolerance; when other tests add rows to what it shows, it gets data of its own instead."
      : undefined,
  ]
    .filter((sentence) => sentence !== undefined)
    .join(" ");
}

/** The coupled tests one design repairs: those of the APIs, or those of the screens. */
export interface CoupledKind {
  /** Whether they are tests of the APIs, which a design of the APIs alone reads. */
  readonly api: boolean;
  readonly tests: readonly CoupledTest[];
}

/**
 * The coupled tests, by the design that repairs them: a design reads the tests of its kind alone.
 *
 * @param coupled - The tests to repair.
 * @param repository - Folder of the applications, relative to the root, and that of the tests inside each.
 * @returns Those of the screens, then those of the APIs; a kind without any is left out.
 */
export function coupledKinds(coupled: readonly CoupledTest[], repository: { readonly appsDir: string; readonly testsDir: string }): CoupledKind[] {
  return [false, true].flatMap((api) => {
    const tests = coupled.filter(({ path }) => isApiTest(path, repository) === api);
    return tests.length === 0 ? [] : [{ api, tests }];
  });
}

/** Whether the verdict of this identifier is that of the test at this path. */
function isOf(id: string, path: string): boolean {
  const file = id.split(" › ")[1]?.replace(/:\d+$/, "");
  return file !== undefined && (path === file || path.endsWith(`/${file}`));
}
