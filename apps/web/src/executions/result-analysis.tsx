import { Icon } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { isFailureReading, type ResultReading } from "@open-qa-stack/domain/sessions";
import { locale, t } from "../i18n/i18n.ts";

/** A confidence from 0 to 1 as a person reads it, with two decimals in their language. */
function confidenceText(confidence: number): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(confidence);
}

/**
 * What the analyst read of a failure, on a card in the tint of the agents: a diagnosis, never a fact. Its
 * qualification and its confidence, why, the cause it shares with other tests, and the sources it rests on; or why it
 * read nothing.
 *
 * @param props - The reading of the result; none before the analysis ended.
 * @returns The card; nothing without a reading.
 */
export function ResultAnalysis({ reading }: { readonly reading: ResultReading | undefined }): ReactNode {
  if (reading === undefined) return null;
  if (!isFailureReading(reading)) return <p className="result-analysis-none">{t("reading.unavailable", { reason: reading.unavailable })}</p>;
  return (
    <section className="result-analysis" aria-label={t("reading.label")}>
      <header className="result-analysis-head">
        <span className="result-analysis-mark" aria-hidden="true">
          <Icon name="agent" size={18} />
        </span>
        <span className="result-analysis-title">{t("result.analysis")}</span>
        <span className="result-analysis-qualification">
          {t(`reading.qualifications.${reading.qualification}`)} · {t("reading.confidence", { value: confidenceText(reading.confidence) })}
        </span>
      </header>
      <p className="result-analysis-text">{reading.text}</p>
      {reading.cause !== undefined && <p className="result-analysis-cause">{t("reading.cause", { cause: reading.cause })}</p>}
      {reading.sources.length > 0 && (
        <ul className="result-analysis-sources" aria-label={t("reading.sourcesLabel")}>
          {reading.sources.map((source, index) => (
            <li key={index}>
              <b>{t(`reading.sources.${source.kind}`)}</b> {source.reference}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
