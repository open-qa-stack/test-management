import { Card, Icon } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { Campaign, CampaignStatus } from "@open-qa-stack/domain/sessions";
import { dayText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";

/** The states of a campaign, in the order of its life. */
const STATES: readonly CampaignStatus[] = ["planned", "ready", "in_progress", "closed"];

/** What a step of the life of a campaign says under its name: the day it was reached and what it fixed, or what ends it; nothing the campaign does not tell. */
function noteOf(state: CampaignStatus, campaign: Campaign): string | undefined {
  if (state === "planned") return dayText(campaign.createdAt);
  if (state === "ready")
    return campaign.readyAt === undefined ? undefined : `${dayText(campaign.readyAt)} · ${t("campaign.testCount", { count: campaign.tests.length })}`;
  if (state === "closed") return campaign.closedAt === undefined ? t("campaign.closedWhen") : dayText(campaign.closedAt);
  return undefined;
}

/**
 * The life of a campaign as steps across a card: those it went through ticked, the one it is at marked, those to come
 * left empty, each with the day it was reached; then what ends it, when it can be.
 *
 * @param props - The campaign, and the gesture that closes it while it may be.
 * @returns The card.
 */
export function CampaignLifecycle({ campaign, close }: { readonly campaign: Campaign; readonly close?: ReactNode }): ReactNode {
  const at = STATES.indexOf(campaign.status);
  return (
    <Card padding="lg" title={t("campaign.lifecycleTitle")}>
      <div className="campaign-lifecycle">
        <ol aria-label={t("campaign.lifecycle")}>
          {STATES.map((state, rank) => {
            const where = rank < at || campaign.status === "closed" ? "done" : rank === at ? "current" : "todo";
            const note = noteOf(state, campaign);
            return (
              <li key={state} className={`campaign-life-${where}`} {...(where === "current" ? { "aria-current": "step" as const } : {})}>
                <span className="campaign-life-mark" aria-hidden="true">
                  {where === "done" && <Icon name="check" size={13} />}
                  {where === "current" && <Icon name="play" size={12} />}
                </span>
                <span className="campaign-life-text">
                  <b>{t(`campaigns.statuses.${state}`)}</b>
                  {note !== undefined && <span className="campaign-life-note">{note}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        {close}
      </div>
    </Card>
  );
}
