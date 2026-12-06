import { Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { isFailureReading, type ResultReading } from "@open-qa-stack/domain/sessions";
import { locale, t } from "../i18n/i18n.ts";

/** A confidence from 0 to 1 as a person reads it, with two decimals in their language. */
function confidenceText(confidence: number): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(confidence);
}

/**
 * What the analyst read of a failure, marked as coming from an agent: a diagnosis, never a fact. Its qualification and
 * its confidence, why, the cause it shares with other tests, and the sources it rests on; or why it read nothing.
 *
 * @param props - The reading of the result; none before the analysis ended.
 * @returns The note; nothing without a reading.
 */
export function FailureReadingNote({ reading }: { readonly reading: ResultReading | undefined }): ReactNode {
  if (reading === undefined) return null;
  if (!isFailureReading(reading)) return <p className="small muted failure-reading-none">{t("reading.unavailable", { reason: reading.unavailable })}</p>;
  return (
    <section className="failure-reading" aria-label={t("reading.label")}>
      <header className="failure-reading-head">
        <Status tone="ai">{t("reading.byAgent")}</Status>
        <b>{t(`reading.qualifications.${reading.qualification}`)}</b>
        <span className="small muted">{t("reading.confidence", { value: confidenceText(reading.confidence) })}</span>
      </header>
      <p className="failure-reading-text">{reading.text}</p>
      {reading.cause !== undefined && <p className="small">{t("reading.cause", { cause: reading.cause })}</p>}
      <ul className="small muted failure-reading-sources" aria-label={t("reading.sourcesLabel")}>
        {reading.sources.map((source, index) => (
          <li key={index}>
            <b>{t(`reading.sources.${source.kind}`)}</b> {source.reference}
          </li>
        ))}
      </ul>
    </section>
  );
}
