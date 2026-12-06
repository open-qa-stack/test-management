import { Status, type StatusTone } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { CampaignStatus } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";

/** The tone of each state of a campaign: what is still prepared, what runs, what is over. */
const TONES: Readonly<Record<CampaignStatus, StatusTone>> = { planned: "outline", ready: "info", in_progress: "info", closed: "neutral" };

/** Where a campaign is in its life, as a badge. */
export function CampaignStatusBadge({ status }: { readonly status: CampaignStatus }): ReactNode {
  return <Status tone={TONES[status]}>{t(`campaigns.statuses.${status}`)}</Status>;
}
