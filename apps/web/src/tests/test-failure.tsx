import type { FormEventHandler, ReactNode } from "react";
import type { TestExecution } from "@open-qa-stack/domain/sessions";
import { Disclosure, Notice } from "@open-qa-stack/ui";
import { agentHref } from "../agent/agent-paths.ts";
import { resultHref } from "../executions/executions-paths.ts";
import { Comparison } from "../executions/test-run.tsx";
import { dateText, durationText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { originName } from "../i18n/vocabulary.ts";
import { Icon } from "../ui/icon.tsx";
import { FailureQualification, type QualifyingState } from "./failure-qualification.tsx";

/** What is asked of the agent for a test that failed: to find why and to repair it, with its path and where it failed. */
function requestFor(path: string, { result: { title, failure } }: TestExecution): string {
  const step = failure?.step === undefined ? "" : t("test.todo.atStep", failure.step);
  return t("test.todo.request", { title, path, step });
}

/** When and where the test failed last, in a line: its date, how long it took, what ran it, the environment and the version. */
function factsOf(latest: TestExecution): string {
  const { result } = latest;
  return [
    dateText(latest.ranAt),
    durationText(result.durationMs),
    originName(latest.origin),
    ...(latest.environment === undefined ? [] : [latest.environment]),
    ...(result.version === undefined ? [] : [t("test.versionShort", { number: result.version })]),
  ].join(" · ");
}

/** What the failure card of a test needs. */
export interface TestFailureProps {
  /** The path of the test. */
  readonly path: string;
  /** How many steps its file writes, which the step it failed at is counted out of. */
  readonly steps: number;
  /** Its latest execution. */
  readonly latest: TestExecution | undefined;
  /** The link to the panel that reports a defect of it. */
  readonly report?: string;
  /** Where the qualification of the failure stands. */
  readonly qualifying?: QualifyingState;
  /** Keeps a qualification of the failure, from its form; none offers the form. */
  readonly onQualify?: FormEventHandler<HTMLFormElement> | undefined;
}

/**
 * What a test whose last run failed opens on: the failure in a sentence, in its tone, with the step it failed at, when
 * and where, and the way to that result; then, folded under what to do, what its assertion expected and received side by side, or else
 * the first line of its error, how it is qualified — by a person, or else by what the analyst read — with the form that
 * qualifies it, then what to do — the agent to ask, whose request is written for the person to send, and the defect to report.
 *
 * @param props - The path of the test, how many steps it writes, its latest execution, and the link that reports a defect of it.
 * @returns The failure; nothing for a test whose last run did not fail.
 */
export function TestFailure({ path, steps, latest, report, qualifying = { pending: false }, onQualify }: TestFailureProps): ReactNode {
  if (latest?.result.verdict !== "failed") return null;
  const { failure } = latest.result;
  const where = failure?.step === undefined ? t("test.failure.failed") : t("test.failure.atStep", { step: failure.step.number, count: steps });
  return (
    <section className="test-failure" aria-label={t("test.failure.label")}>
      <Notice tone="ko" title={failure?.message ?? where}>
        {failure?.message === undefined ? factsOf(latest) : `${where} · ${factsOf(latest)}`} · <a href={resultHref(latest.id, path)}>{t("test.lastResult")}</a>
      </Notice>
      <Disclosure title={t("test.failure.todo")} hint={t("test.failure.todoHint")}>
        {failure?.expected !== undefined && failure.received !== undefined && <Comparison expected={failure.expected} received={failure.received} />}
        <FailureQualification latest={latest} qualifying={qualifying} onQualify={onQualify} />
        <p className="test-failure-note">{t("test.todo.note")}</p>
        <div className="test-failure-actions">
          <a className="btn" href={agentHref(requestFor(path, latest))}>
            <Icon name="agent" /> {t("test.todo.ask")}
          </a>
          {report !== undefined && (
            <a className="btn" href={report}>
              {t("test.todo.report")}
            </a>
          )}
        </div>
      </Disclosure>
    </section>
  );
}
