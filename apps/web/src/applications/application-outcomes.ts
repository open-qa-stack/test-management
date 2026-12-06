import type { LastVerdict, RepositoryTest } from "@open-qa-stack/domain/sessions";
import { verdictOf } from "../tests/tests-screen.tsx";
import type { ApplicationOutcomes } from "./applications-screen.tsx";

/**
 * How the tests of each application came out the last time each ran, by the identifier of the application: a test
 * counts for each application it covers, a flaky pass as a pass.
 *
 * @param tests - The tests of the repository.
 * @param verdicts - What came of each test the last time it ran.
 * @returns The outcomes of each application that has tests.
 */
export function outcomesByApplication(tests: readonly RepositoryTest[], verdicts: readonly LastVerdict[]): ReadonlyMap<string, ApplicationOutcomes> {
  const outcomes = new Map<string, ApplicationOutcomes>();
  for (const test of tests) {
    const verdict = verdictOf(test, verdicts);
    for (const application of test.applications) {
      const { passed, failed, notRun } = outcomes.get(application) ?? { passed: 0, failed: 0, notRun: 0 };
      outcomes.set(application, {
        passed: passed + (verdict === "passed" || verdict === "flaky" ? 1 : 0),
        failed: failed + (verdict === "failed" ? 1 : 0),
        notRun: notRun + (verdict === undefined ? 1 : 0),
      });
    }
  }
  return outcomes;
}
