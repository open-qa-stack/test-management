import type { ExecutionResult } from "./execution.ts";
import { isFailureReading } from "./failure-reading.ts";

/**
 * The tests of an execution the analyst read as failing because the application changed on purpose, which a person has
 * not qualified otherwise since: each must follow the change.
 *
 * @param results - What came of the tests of the execution.
 * @returns Those tests, in the order of the report.
 */
export function changedUnder(results: readonly ExecutionResult[]): ExecutionResult[] {
  return results.filter(({ verdict, reading, qualifications = [] }) => {
    const last = qualifications.at(-1)?.qualification ?? (reading !== undefined && isFailureReading(reading) ? reading.qualification : undefined);
    return verdict === "failed" && last === "intended_change";
  });
}

/**
 * Writes what a session that brings tests up to date is asked: to repair each test the application changed under, with
 * what the analyst read of it, keeping to what it verifies.
 *
 * @param changed - The tests, each with its reading.
 * @returns The request, in the words of the harness.
 */
export function updateRequest(changed: readonly ExecutionResult[]): string {
  const lines = changed.map(({ path, title, reading }) => {
    const read = reading !== undefined && isFailureReading(reading) ? `: ${reading.text}` : ".";
    return `- ${path} › ${title}${read}`;
  });
  return [
    "Repair these tests: they failed because the application changed on purpose, as the failure analyst read it, and each must follow the change.",
    ...lines,
    "Keep to what each verifies: change only what the application changed.",
  ].join("\n");
}
