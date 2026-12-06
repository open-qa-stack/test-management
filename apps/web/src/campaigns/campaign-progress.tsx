import { Card, OutcomeBar, Progress, Score } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { CampaignCounts, TestLaunch } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { statusCount } from "../i18n/vocabulary.ts";

/** The verdicts a campaign counts, in the order its bar shows them. */
const PARTS: readonly (keyof CampaignCounts)[] = ["passed", "flaky", "skipped", "failed", "not_run"];

/** How many tests of a campaign ran: all but those not run. */
export function ranOf(counts: CampaignCounts): number {
  return counts.passed + counts.failed + counts.flaky + counts.skipped;
}

/** The bar of the verdicts of a campaign: a part for each, as long as how many came to it, what was not run left empty. */
export function CampaignBar({ counts }: { readonly counts: CampaignCounts }): ReactNode {
  return (
    <span className="campaign-bar" aria-hidden="true">
      {PARTS.map((verdict) => (
        <span key={verdict} className={`verdict-part ${verdict}`} style={{ flexGrow: counts[verdict] }} />
      ))}
    </span>
  );
}

/** The counts a person reads under the bar of a campaign: what passed, then what failed, then the rest, in their tones. */
const COUNTED: readonly (readonly [keyof CampaignCounts, string])[] = [
  ["passed", "oq-text-ok"],
  ["flaky", "muted"],
  ["failed", "oq-text-ko"],
  ["skipped", "muted"],
  ["not_run", "muted"],
];

/** How many tests of a verdict a campaign counts, a failure said as such. */
function countText(verdict: keyof CampaignCounts, count: number): string {
  return verdict === "failed" ? t("executions.failures", { count }) : statusCount(verdict, count);
}

/**
 * How far a campaign went: how many of its tests ran, large, out of how many, the bar of their outcomes, then how many
 * came to each verdict in its tone.
 *
 * @param props - How many tests of the campaign came to each verdict.
 * @returns The card.
 */
export function CampaignProgressCard({ counts }: { readonly counts: CampaignCounts }): ReactNode {
  const ran = ranOf(counts);
  const total = ran + counts.not_run;
  return (
    <Card padding="lg">
      <section className="campaign-summary" aria-label={t("campaign.progress")}>
        <span className="campaign-summary-label">{t("campaign.progress")}</span>
        <Score value={ran} note={t("campaign.ranOf", { total })} />
        <OutcomeBar
          passed={counts.passed + counts.flaky}
          failed={counts.failed}
          notRun={counts.not_run + counts.skipped}
          label={t("campaign.ran", { ran, total })}
        />
        <p className="campaign-summary-counts">
          {COUNTED.filter(([verdict]) => counts[verdict] > 0).map(([verdict, tone]) => (
            <span key={verdict} className={tone}>
              {countText(verdict, counts[verdict])}
            </span>
          ))}
        </p>
      </section>
    </Card>
  );
}

/**
 * The launch of the tests of a campaign that runs: how many finished out of how many, what it does meanwhile, and a bar
 * that fills as they finish, or runs while it prepares.
 *
 * @param props - The launch.
 * @returns The card.
 */
export function CampaignLaunchCard({ launch }: { readonly launch: TestLaunch }): ReactNode {
  const finished = launch.progress?.finished.length ?? 0;
  const total = launch.progress?.total;
  return (
    <Card padding="lg">
      <section className="campaign-launch" role="status">
        <span className="campaign-spinner" aria-hidden="true" />
        <span className="campaign-launch-text">
          <b>{total === undefined ? t("campaign.launchPreparing") : t("campaign.launchProgress", { finished, total })}</b>
          <span className="campaign-launch-note">{t("campaign.launching")}</span>
          <Progress {...(total === undefined || total === 0 ? {} : { value: finished / total })} label={t("campaign.launchLabel")} />
        </span>
      </section>
    </Card>
  );
}
