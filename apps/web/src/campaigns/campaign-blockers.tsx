import { Card, Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { failureStanding, type CampaignResult, type ListedDefect } from "@open-qa-stack/domain/sessions";
import { resultHref } from "../executions/executions-paths.ts";
import { t } from "../i18n/i18n.ts";
import { SEVERITY_TONES } from "../defects/defects-screen.tsx";

/** The defect reported of a test of a campaign that keeps it from passing, when there is one. */
export function defectOf(result: CampaignResult, defects: readonly ListedDefect[]): ListedDefect | undefined {
  return defects.find(({ test }) => test.path === result.path && test.title === result.title);
}

/** A failure of a campaign the defect reported of it tells: its severity, its title, its reference and where it stands. */
function DefectBlocker({ defect, result }: { readonly defect: ListedDefect; readonly result: CampaignResult }): ReactNode {
  return (
    <a className="campaign-blocker" href={resultHref(result.execution!, result.path)}>
      <Status tone={SEVERITY_TONES[defect.severity]}>{defect.severity}</Status>
      <span className="campaign-blocker-text">
        <b>{defect.title}</b>
        <span className="campaign-blocker-note">
          {defect.id} · {t(`defects.stages.${defect.stage}`)}
        </span>
      </span>
    </a>
  );
}

/** A failure of a campaign no defect tells: its qualification — a person's, or else the analyst's reading, said so — its test and the cause it shares. */
function QualifiedBlocker({ result }: { readonly result: CampaignResult }): ReactNode {
  const standing = failureStanding(result);
  return (
    <a className="campaign-blocker" href={resultHref(result.execution!, result.path)}>
      <Status tone={standing === undefined ? "outline" : standing.byPerson ? "neutral" : "ai"}>
        {standing === undefined ? t("campaign.notQualified") : t(`reading.qualifications.${standing.qualification}`)}
      </Status>
      <span className="campaign-blocker-text">
        <b title={result.path}>{result.title}</b>
        {(standing?.cause !== undefined || standing?.byPerson === false) && (
          <span className="campaign-blocker-note">
            {[standing.cause, standing.byPerson ? undefined : t("campaign.byAnalyst")].filter((part) => part !== undefined).join(" · ")}
          </span>
        )}
      </span>
    </a>
  );
}

/**
 * What keeps a campaign from passing: each test whose last run in it failed, told by the defect reported of it when
 * there is one, by its qualification otherwise. Nothing while no test failed.
 *
 * @param props - What came of each test of the campaign, and the defects that keep it from passing.
 * @returns The card.
 */
export function CampaignBlockers({ results, defects }: { readonly results: readonly CampaignResult[]; readonly defects: readonly ListedDefect[] }): ReactNode {
  const failed = results.filter(({ verdict }) => verdict === "failed");
  if (failed.length === 0) return null;
  return (
    <Card padding="lg">
      <section className="campaign-summary" aria-labelledby="campaign-blockers">
        <span className="campaign-summary-label" id="campaign-blockers">
          {t("campaign.blockers")}
        </span>
        <ul className="campaign-blockers">
          {failed.map((result) => {
            const defect = defectOf(result, defects);
            return (
              <li key={`${result.path}:${result.title}`}>
                {defect === undefined ? <QualifiedBlocker result={result} /> : <DefectBlocker defect={defect} result={result} />}
              </li>
            );
          })}
        </ul>
      </section>
    </Card>
  );
}
