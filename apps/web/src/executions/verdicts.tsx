import { Status, type StatusTone } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { ExecutionResult, ExecutionVerdict } from "@open-qa-stack/domain/sessions";
import { statusCount, statusName } from "../i18n/vocabulary.ts";

/** The verdicts, in the order a summary counts them, each with the tone of its badge. */
const VERDICTS: readonly (readonly [ExecutionVerdict, StatusTone])[] = [
  ["failed", "ko"],
  ["flaky", "warn"],
  ["passed", "ok"],
  ["skipped", "neutral"],
];

/** The tone of the badge of a verdict. */
const toneOf = (verdict: ExecutionVerdict): StatusTone => VERDICTS.find(([known]) => known === verdict)![1];

/**
 * What came of a test, as a badge.
 *
 * @param props - The verdict.
 * @returns The badge.
 */
export function VerdictBadge({ verdict }: { readonly verdict: ExecutionVerdict }): ReactNode {
  return <Status tone={toneOf(verdict)}>{statusName(verdict)}</Status>;
}

/**
 * How many tests of an execution came to each verdict, those none came to left out, the failures first.
 *
 * @param props - The results of the execution.
 * @returns The badges.
 */
export function VerdictCounts({ results }: { readonly results: readonly Pick<ExecutionResult, "verdict">[] }): ReactNode {
  return VERDICTS.map(([verdict, tone]) => [verdict, tone, results.filter((result) => result.verdict === verdict).length] as const)
    .filter(([, , count]) => count > 0)
    .map(([verdict, tone, count]) => (
      <Status key={verdict} tone={tone}>
        {statusCount(verdict, count)}
      </Status>
    ));
}

/**
 * Puts the results of an execution in the order a person reads them: the failures first, then the others, each in the order of the report.
 *
 * @param results - The results, in the order of the report.
 * @returns The same results, reordered.
 */
export function failuresFirst<Result extends Pick<ExecutionResult, "verdict">>(results: readonly Result[]): readonly Result[] {
  const rank = (result: Result): number => VERDICTS.findIndex(([verdict]) => verdict === result.verdict);
  return results
    .map((result, order) => ({ result, order }))
    .toSorted((left, right) => rank(left.result) - rank(right.result) || left.order - right.order)
    .map(({ result }) => result);
}
