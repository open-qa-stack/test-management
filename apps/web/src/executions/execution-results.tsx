import { Card, OutcomeBadge } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { resultChange, type Execution, type ExecutionResult, type RepositoryTest, type ResultChange } from "@open-qa-stack/domain/sessions";
import { ApplicationLabel } from "../applications/application-label.tsx";
import { durationText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { statusName } from "../i18n/vocabulary.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { shownIn, type ExecutionView } from "./execution-view.ts";
import { resultHref } from "./executions-paths.ts";
import { FailureNote } from "./failure-note.tsx";
import { failuresFirst, VerdictBadge } from "./verdicts.tsx";

/** The tone of the words of what an execution may change for a test: a new failure in that of a failure, a fix in that of a success. */
const CHANGES: Readonly<Record<ResultChange, string>> = { new_failure: "oq-text-ko", still_failing: "exec-change-still", fixed: "oq-text-ok" };

/** What the execution changed for a test since its last run, in words; nothing when nothing changed. */
function changeText(result: ExecutionResult): ReactNode {
  const change = resultChange(result);
  return change === undefined ? null : <span className={CHANGES[change]}>{t(`execution.change.${change}`)}</span>;
}

/** The test of the repository each test of an execution is, as the repository says it now. */
export type RepositoryTestOf = (result: Pick<ExecutionResult, "path" | "title">) => RepositoryTest | undefined;

/**
 * Finds the test of the repository a test of an execution is.
 *
 * @param tests - The tests of the repository; none until they are read.
 * @returns What gives it, by the path and the title of the test.
 */
export function repositoryTestsOf(tests: readonly RepositoryTest[]): RepositoryTestOf {
  const known = new Map(tests.map((test) => [JSON.stringify([test.path, test.title]), test]));
  return ({ path, title }) => known.get(JSON.stringify([path, title]));
}

/** Whether a test holds every word of a search, in its title, its path or its domain, case aside. */
function matches(result: ExecutionResult, domain: string | undefined, search: string): boolean {
  const text = [result.title, result.path, domain].join(" ").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** A test of the execution, as a line that leads to what came of it: its verdict, what changed since its last run, its title and where it failed, its application, how long it took. */
function ResultRow({
  execution,
  result,
  test,
}: {
  readonly execution: Execution;
  readonly result: ExecutionResult;
  readonly test: RepositoryTest | undefined;
}): ReactNode {
  const application = test?.applications[0];
  return (
    <a className="exec-result-line" href={resultHref(execution.id, result.path)}>
      <span>
        {result.verdict === "failed" || result.verdict === "passed" ? (
          <OutcomeBadge outcome={result.verdict}>{statusName(result.verdict)}</OutcomeBadge>
        ) : (
          <VerdictBadge verdict={result.verdict} />
        )}
      </span>
      <span className="exec-change">{changeText(result)}</span>
      <span className="exec-result-test">
        <span className="exec-result-title">{result.title}</span>
        <FailureNote failure={result.failure} />
      </span>
      <span>{application !== undefined && <ApplicationLabel id={application} />}</span>
      <span className="exec-seconds">{durationText(result.durationMs)}</span>
    </a>
  );
}

/** What the table of the tests of an execution is drawn from. */
export interface ExecutionResultsProps {
  readonly execution: Execution;
  readonly view: ExecutionView;
  /** The words the tests are narrowed to; none for every one. */
  readonly search: string;
  /** The test of the repository each is, which tells its application and its domain. */
  readonly testOf: RepositoryTestOf;
}

/** The tests of the execution a view shows, narrowed to a search, as a table, the failures first. */
export function ExecutionResults({ execution, view, search, testOf }: ExecutionResultsProps): ReactNode {
  if (execution.results.length === 0) return <EmptyState title={t("execution.noTest")} />;
  const inView = shownIn(execution.results, view);
  if (inView.length === 0) return <EmptyState title={t("execution.noneInView")} />;
  const shown = failuresFirst(inView.filter((result) => matches(result, testOf(result)?.domain, search)));
  if (shown.length === 0) return <EmptyState title={t("execution.noMatch")} />;
  return (
    <Card>
      <div className="exec-result-line exec-result-head" aria-hidden="true">
        <span>{t("execution.columns.result")}</span>
        <span>{t("execution.columns.change")}</span>
        <span>{t("execution.columns.test")}</span>
        <span>{t("execution.columns.application")}</span>
        <span className="exec-seconds">{t("execution.columns.duration")}</span>
      </div>
      {shown.map((result, rank) => (
        <ResultRow key={rank} execution={execution} result={result} test={testOf(result)} />
      ))}
    </Card>
  );
}
