import { Button, Field, Notice, OutcomeIcon, RadioCard, TextArea, TextInput } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import { DEFECT_SEVERITIES, MAX_DEFECT_DESCRIPTION, MAX_DEFECT_TITLE, type TestExecution } from "@open-qa-stack/domain/sessions";
import { dateText } from "../i18n/formats.ts";
import { locale, t } from "../i18n/i18n.ts";
import { SidePanel } from "../ui/side-panel.tsx";

/** The identifier of the form of the panel, which its foot submits. */
const FORM = "defect-report";

/** Where the reporting of a defect stands: under way, or refused with why. */
export interface DefectReporting {
  readonly pending: boolean;
  readonly refusal?: string;
}

/**
 * What the harness writes of a failure for the description of a defect: the step it failed at, its error, what it
 * expected and received, and the execution, each on a line.
 *
 * @param latest - The execution the test failed in.
 * @returns The description.
 */
export function failureDescription({ id, ranAt, result: { failure } }: TestExecution): string {
  return [
    failure?.step === undefined ? undefined : t("defects.report.atStep", { number: failure.step.number, title: failure.step.title }),
    failure?.message === undefined ? undefined : t("defects.report.error", { message: failure.message }),
    failure?.expected === undefined ? undefined : t("defects.report.expected", { expected: failure.expected }),
    failure?.received === undefined ? undefined : t("defects.report.received", { received: failure.received }),
    t("defects.report.execution", { id, date: dateText(ranAt) }),
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

/**
 * The panel that reports a defect of a test that failed: the failure it comes from, its title and its description,
 * written for the person from the failure and theirs to change, and how serious it is, among four cards. The instance
 * keeps it, and the defects list it.
 *
 * @param props - The test and the execution it failed in, the link that closes the panel, what submits the form, and where the reporting stands.
 * @returns The panel.
 */
export function DefectReportPanel({
  title,
  latest,
  close,
  onSubmit,
  reporting,
}: {
  readonly title: string;
  readonly latest: TestExecution;
  readonly close: string;
  readonly onSubmit?: FormEventHandler<HTMLFormElement>;
  readonly reporting: DefectReporting;
}): ReactNode {
  const step = latest.result.failure?.step;
  const footer = (
    <div className="save-bar action-bar">
      <Button variant="secondary" href={close}>
        {t("defects.report.cancel")}
      </Button>
      <Button variant="primary" type="submit" form={FORM} disabled={reporting.pending || onSubmit === undefined}>
        {t("defects.report.confirm")}
      </Button>
    </div>
  );
  return (
    <SidePanel id="defect-report-title" title={t("defects.report.title")} close={close} footer={footer}>
      {/* The words written from the failure are drawn again in the language the console speaks once it read it. */}
      <form key={locale()} id={FORM} className="defect-report" onSubmit={onSubmit}>
        <p className="defect-report-lead">{t("defects.report.lead")}</p>
        <div className="defect-report-failure">
          <OutcomeIcon outcome="failed" label={t("defects.report.failed")} />
          <span className="defect-report-failure-text">
            <b>{title}</b>
            <span>{t("defects.report.lastFailure", { date: dateText(latest.ranAt) })}</span>
          </span>
        </div>
        <input type="hidden" name="execution" value={latest.id} />
        <Field label={t("defects.report.titleField")}>
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              {...(describedBy === undefined ? {} : { describedBy })}
              name="title"
              required
              maxLength={MAX_DEFECT_TITLE}
              defaultValue={step === undefined ? t("defects.report.fails", { title }) : t("defects.report.failsAt", { title, step: step.number })}
            />
          )}
        </Field>
        <fieldset className="defect-report-severity" aria-describedby="defect-severity-hint">
          <legend>{t("defects.report.severity")}</legend>
          <span className="defect-report-severities">
            {DEFECT_SEVERITIES.map((severity) => (
              <RadioCard
                key={severity}
                name="severity"
                value={severity}
                label={severity}
                description={t(`defects.severityWords.${severity}`)}
                defaultChecked={severity === "S2"}
                compact
              />
            ))}
          </span>
          <span id="defect-severity-hint" className="defect-report-hint">
            {t("defects.report.severityHint")}
          </span>
        </fieldset>
        <Field label={t("defects.report.description")}>
          {({ id, describedBy }) => (
            <TextArea
              id={id}
              {...(describedBy === undefined ? {} : { describedBy })}
              name="description"
              rows={8}
              maxLength={MAX_DEFECT_DESCRIPTION}
              defaultValue={failureDescription(latest)}
            />
          )}
        </Field>
        {reporting.refusal !== undefined && <Notice tone="ko">{reporting.refusal}</Notice>}
        <p className="defect-report-hint">{t("defects.report.kept")}</p>
      </form>
    </SidePanel>
  );
}
