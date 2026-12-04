import { reportEntries, type JsonStep } from "../report/json-report.ts";

/** How a step of a title ended in an execution: `failed` when it failed in one of its tests, `passed` otherwise. */
export interface ExecutionStep {
  /** Its title, as the test or the block wrote it. */
  readonly title: string;
  readonly result: "passed" | "failed";
}

/**
 * The steps of an execution, one per title, from the report its runner wrote: each step at any depth of the last
 * attempt of each test, `failed` when it failed in one of them.
 *
 * @param json - The text of the report, the JSON of the Playwright reporter.
 * @returns Each title once, in the order the report first gives it; none for a report that cannot be read.
 */
export function executionSteps(json: string): ExecutionStep[] {
  const failed = new Map<string, boolean>();
  const walk = (steps: readonly JsonStep[]): void => {
    for (const step of steps) {
      failed.set(step.title, failed.get(step.title) === true || step.error !== undefined);
      walk(step.steps ?? []);
    }
  };
  for (const { test } of reportEntries(json) ?? []) walk(test.results.at(-1)?.steps ?? []);
  return [...failed].map(([title, failing]) => ({ title, result: failing ? "failed" : "passed" }));
}
