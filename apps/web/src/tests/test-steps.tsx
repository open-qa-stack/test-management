import type { ReactNode } from "react";
import { stepWording, type ExecutionFailure, type RepositoryTest } from "@open-qa-stack/domain/sessions";
import { Card, Steps, type Step } from "@open-qa-stack/ui";
import { t } from "../i18n/i18n.ts";
import { Icon } from "../ui/icon.tsx";

/**
 * The steps of a test as a screen tells them: what each does as its file writes it, the calls a step of a test of an
 * API makes, and, where the last run failed, what was expected and received there and the error it met; the steps
 * after it are said not played.
 *
 * @param test - The test.
 * @param failure - Where and why its last run failed, when it did.
 * @returns The steps, the one it failed at marked.
 */
export function stepsOf(test: RepositoryTest, failure: ExecutionFailure | undefined): readonly Step[] {
  const failedAt = failure?.step?.number;
  return test.steps.map((title, rank) => {
    const number = rank + 1;
    const failed = failedAt === number;
    const notes = [
      ...(test.requests?.[rank] ?? []).map((call) => (
        <span key={call} className="tests-step-call">
          {call}
        </span>
      )),
      ...(failed && failure?.expected !== undefined && failure.received !== undefined
        ? [<span key="compared">{t("tests.pane.compared", { expected: failure.expected, received: failure.received })}</span>]
        : []),
      ...(failed && failure?.message !== undefined
        ? [
            <span key="failed" className="tests-step-ko">
              {t("tests.pane.nonCompliant", { message: failure.message })}
            </span>,
          ]
        : []),
      ...(failedAt !== undefined && number > failedAt
        ? [
            <span key="skipped" className="tests-step-skipped">
              {t("tests.pane.notPlayed", { step: failedAt })}
            </span>,
          ]
        : []),
    ];
    return { title: stepWording(title).text, ...(notes.length === 0 ? {} : { description: notes }), state: failed ? "failed" : "todo" };
  });
}

/** What the steps of a test need. */
export interface TestStepsProps {
  readonly test: RepositoryTest;
  /** The link to the panel that changes a step, by its number. */
  readonly editHref: (number: number) => string;
  /** Where its last run failed, when it did. */
  readonly failure?: ExecutionFailure;
}

/**
 * What the test checks, step by step, numbered as its file numbers them: the step the last run failed at marked, in
 * the tone of the failure, with what did not conform. A pencil leads each step to the panel that changes its text.
 *
 * @param props - The test, the link to the panel of a step by its number, and where its last run failed.
 * @returns The card.
 */
export function TestSteps({ test, editHref, failure }: TestStepsProps): ReactNode {
  return (
    <Card title={t("tests.pane.whatItChecks")} actions={<span className="test-card-count">{t("tests.steps", { count: test.steps.length })}</span>}>
      {test.steps.length === 0 ? (
        <p className="test-none">{t("test.noWrittenStep")}</p>
      ) : (
        <Steps
          ruled
          label={t("tests.pane.whatItChecks")}
          steps={stepsOf(test, failure).map((step, rank) => ({
            ...step,
            trailing: (
              <a className="btn ghost sm test-step-edit" href={editHref(rank + 1)} aria-label={t("test.editStepNamed", { number: rank + 1 })}>
                <Icon name="pen" />
              </a>
            ),
          }))}
        />
      )}
    </Card>
  );
}
