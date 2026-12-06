import { Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { FAILURE_QUALIFICATIONS, failureStanding, type CampaignResult } from "@open-qa-stack/domain/sessions";
import { resultHref } from "../executions/executions-paths.ts";
import { t } from "../i18n/i18n.ts";

/**
 * What keeps a campaign from passing: the tests whose last run in it failed, with how many are qualified and how many
 * of each qualification, then each test with its qualification — a person's, or else the analyst's reading, said so —
 * and the cause it shares with others. Nothing while no test failed.
 *
 * @param props - What came of each test of the campaign.
 * @returns The section.
 */
export function CampaignBlockers({ results }: { readonly results: readonly CampaignResult[] }): ReactNode {
  const failed = results.filter(({ verdict }) => verdict === "failed").map((result) => ({ result, standing: failureStanding(result) }));
  if (failed.length === 0) return null;
  const qualified = failed.filter(({ standing }) => standing !== undefined).length;
  const summary = [
    ...FAILURE_QUALIFICATIONS.map((qualification) => ({
      qualification,
      count: failed.filter(({ standing }) => standing?.qualification === qualification).length,
    }))
      .filter(({ count }) => count > 0)
      .map(({ qualification, count }) => t(`campaign.standings.${qualification}`, { count })),
    ...(qualified < failed.length ? [t("campaign.unqualified", { count: failed.length - qualified })] : []),
  ];
  return (
    <section className="card campaign-blockers" aria-labelledby="campaign-blockers">
      <header className="campaign-counts">
        <b id="campaign-blockers">{t("campaign.blockers")}</b>
        <span className="small muted">{t("campaign.qualifiedOf", { count: failed.length, qualified })}</span>
      </header>
      <p className="small campaign-blockers-summary">{summary.join(" · ")}</p>
      {failed.map(({ result, standing }) => (
        <a key={`${result.path}:${result.title}`} className="row campaign-result" href={resultHref(result.execution!, result.path)}>
          <div className="grow">
            <b title={result.path}>{result.title}</b>
            {standing?.cause !== undefined && <div className="small muted">{standing.cause}</div>}
          </div>
          {standing === undefined ? (
            <span className="small muted">{t("campaign.notQualified")}</span>
          ) : (
            <span className="campaign-standing small">
              {t(`reading.qualifications.${standing.qualification}`)}
              {!standing.byPerson && <Status tone="ai">{t("campaign.byAnalyst")}</Status>}
            </span>
          )}
        </a>
      ))}
    </section>
  );
}
