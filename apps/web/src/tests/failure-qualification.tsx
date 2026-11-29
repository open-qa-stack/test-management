import type { FormEventHandler, ReactNode } from "react";
import { FAILURE_QUALIFICATIONS, MAX_QUALIFICATION_COMMENT, isFailureReading, type TestExecution } from "@open-qa-stack/domain/sessions";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { FailureReadingNote } from "./failure-reading-note.tsx";

/** Where the qualification of a failure stands: being kept, refused with why, or kept. */
export interface QualifyingState {
  readonly pending: boolean;
  readonly refusal?: string;
  /** Whether the last one asked was kept. */
  readonly kept?: boolean;
}

/** What the qualification of a failure needs. */
export interface FailureQualificationProps {
  /** The execution the test failed in. */
  readonly latest: TestExecution;
  readonly qualifying: QualifyingState;
  /** Keeps the qualification, from its form; none offers the form. */
  readonly onQualify?: FormEventHandler<HTMLFormElement> | undefined;
}

/**
 * How the failure is qualified: by a person, when one did — their qualification, why, and when, the reading of the
 * agent folded under it — or by the agent; then the form that qualifies it, which confirms the reading of the agent in
 * one press, or takes another qualification with why. What came of it is told in a region the reader announces.
 *
 * @param props - The execution of the failure, where its qualification stands, and what keeps one.
 * @returns The qualification and its form.
 */
export function FailureQualification({ latest, qualifying, onQualify }: FailureQualificationProps): ReactNode {
  const { reading, qualifications = [] } = latest.result;
  const last = qualifications.at(-1);
  const read = reading !== undefined && isFailureReading(reading) ? reading : undefined;
  return (
    <>
      {last === undefined ? (
        <FailureReadingNote reading={reading} />
      ) : (
        <section className="failure-qualified" aria-label={t("qualification.label")}>
          <p>
            <b>{t("qualification.by", { qualification: t(`reading.qualifications.${last.qualification}`) })}</b>{" "}
            <span className="small muted">{dateText(last.at)}</span>
          </p>
          {last.comment !== undefined && <p className="small">{last.comment}</p>}
          {reading !== undefined && (
            <details>
              <summary className="small">{t("qualification.reading")}</summary>
              <FailureReadingNote reading={reading} />
            </details>
          )}
        </section>
      )}
      {onQualify !== undefined && (
        <form className="failure-qualify" onSubmit={onQualify} aria-label={t("qualification.form")}>
          <input type="hidden" name="execution" value={latest.id} />
          <input type="hidden" name="title" value={latest.result.title} />
          {read !== undefined && (
            <button type="submit" className="btn" name="confirmed" value={read.qualification} disabled={qualifying.pending}>
              {t("qualification.confirm")}
            </button>
          )}
          <label className="small" htmlFor="failure-qualification">
            {t("qualification.other")}
          </label>
          <select id="failure-qualification" name="qualification" defaultValue={last?.qualification ?? read?.qualification ?? FAILURE_QUALIFICATIONS[0]}>
            {FAILURE_QUALIFICATIONS.map((qualification) => (
              <option key={qualification} value={qualification}>
                {t(`reading.qualifications.${qualification}`)}
              </option>
            ))}
          </select>
          <label className="small" htmlFor="failure-comment">
            {t("qualification.comment")}
          </label>
          <textarea id="failure-comment" name="comment" rows={2} maxLength={MAX_QUALIFICATION_COMMENT} />
          <button type="submit" className="btn" disabled={qualifying.pending}>
            {t("qualification.save")}
          </button>
          <p className="small" role="status">
            {qualifying.pending
              ? t("qualification.pending")
              : qualifying.refusal !== undefined
                ? qualifying.refusal
                : qualifying.kept === true
                  ? t("qualification.kept")
                  : ""}
          </p>
        </form>
      )}
    </>
  );
}
