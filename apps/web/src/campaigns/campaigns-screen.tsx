import { Button, Card, EmptyState as Empty, Field, Filters, OutcomeBadge, Select, Steps, TextArea, TextInput, type Step } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import { campaignVerdict, type CampaignList, type CampaignOverview, type CampaignStatus } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { dayText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { hrefTo } from "../routing/route.ts";
import { CAMPAIGNS_PATH } from "./campaigns-paths.ts";
import { CampaignBar, ranOf } from "./campaign-progress.tsx";
import { campaignDays, campaignEnvironment } from "./campaign-text.ts";
import { CampaignStatusBadge } from "./campaign-status.tsx";
import { campaignHref } from "./campaigns-paths.ts";

/** The states of the campaigns, each a view of the table, in the order a person follows them. */
const CAMPAIGN_VIEWS: readonly CampaignStatus[] = ["in_progress", "ready", "planned", "closed"];

/**
 * Whether a word of the address names a state of a campaign.
 *
 * @param value - The word, if any.
 * @returns Whether it does.
 */
export function isCampaignStatus(value: string | undefined): value is CampaignStatus {
  return CAMPAIGN_VIEWS.some((view) => view === value);
}

/** Where the planning of a campaign stands: idle, asked of the instance, or refused, with why. */
export interface PlanningState {
  readonly pending: boolean;
  readonly refusal?: string;
}

/** What the screen of the campaigns needs. */
export interface CampaignsScreenProps {
  readonly project: string;
  readonly state: PolledState<CampaignList>;
  /** The environments the configuration in force declares, which a campaign runs against. */
  readonly environments: readonly string[];
  /** How many tests the repository holds, which a campaign is chosen among; `undefined` until the instance said. */
  readonly tests: number | undefined;
  readonly planning: PlanningState;
  /** Plans the campaign the form describes. */
  readonly onPlan: FormEventHandler<HTMLFormElement>;
  /** What the screen shows under the campaigns: the scheduled launches. */
  readonly children?: ReactNode;
  /** Whether the panel that plans a campaign is open, as its address asks, once a campaign exists. */
  readonly planOpen?: boolean;
  /** The state the address narrows the campaigns to; every one when none. */
  readonly status?: CampaignStatus | undefined;
}

/** The identifier of the form that plans a campaign, which the foot of its panel submits. */
const PLAN_FORM = "campaign-plan";

/** The fields that say more of a campaign, folded: each with the most characters it takes, and its kind. */
const DETAILS = [
  ["targetVersion", 500, "text"],
  ["owner", 500, "text"],
  ["startsOn", undefined, "date"],
  ["endsOn", undefined, "date"],
] as const;

/** What the form that plans a campaign needs. */
type PlanFormProps = Pick<CampaignsScreenProps, "environments" | "planning" | "onPlan">;

/** The form that plans a campaign: its name and its environment, and what may be said of it, folded; its tests are chosen next. */
function PlanForm({ environments, planning, onPlan }: PlanFormProps): ReactNode {
  return (
    <form id={PLAN_FORM} className="campaign-plan" onSubmit={onPlan}>
      <Field label={t("campaigns.plan.name")}>
        {({ id }) => <TextInput id={id} name="name" required maxLength={200} placeholder={t("campaigns.plan.namePlaceholder")} />}
      </Field>
      <Field label={t("campaigns.plan.environment")}>
        {({ id }) =>
          environments.length === 0 ? (
            <TextInput id={id} name="environment" required />
          ) : (
            <Select
              id={id}
              name="environment"
              defaultValue={environments[0]!}
              choices={environments.map((environment) => ({ value: environment, label: environment }))}
            />
          )
        }
      </Field>
      <details className="campaign-more">
        <summary>
          <Icon name="chevron" size={12} />
          {t("campaigns.plan.more")}
        </summary>
        <div className="campaign-more-fields">
          {DETAILS.map(([name, maxLength, type]) => (
            <Field key={name} label={t(`campaigns.details.${name}`)}>
              {({ id }) => (
                <TextInput
                  id={id}
                  name={name}
                  type={type}
                  {...(maxLength === undefined ? {} : { maxLength })}
                  {...(name === "targetVersion" ? { placeholder: "4.2" } : {})}
                />
              )}
            </Field>
          ))}
          <Field label={t("campaigns.details.objective")}>{({ id }) => <TextArea id={id} name="objective" rows={2} maxLength={500} />}</Field>
        </div>
      </details>
      {planning.refusal !== undefined && (
        <p className="small campaign-refusal" role="alert">
          {planning.refusal}
        </p>
      )}
    </form>
  );
}

/** What a campaign says under its name: its days and who answers for it while it runs, when it was closed, or when it was planned. */
function campaignWhen(campaign: CampaignOverview): string {
  if (campaign.status === "closed" && campaign.closedAt !== undefined) return t("campaigns.closedOn", { day: dayText(campaign.closedAt) });
  const told = [campaignDays(campaign), campaign.owner].filter((part) => part !== undefined);
  return told.length > 0 ? told.join(" · ") : t("campaigns.createdOn", { day: dayText(campaign.createdAt) });
}

/** How far a campaign went: the tests to choose while it has none, how many ran with the bar of their verdicts, or the bar alone once closed. */
function Progress({ campaign }: { readonly campaign: CampaignOverview }): ReactNode {
  const total = ranOf(campaign.counts) + campaign.counts.not_run;
  if (total === 0) return <span className="campaign-row-note">{t("campaigns.toChoose")}</span>;
  if (campaign.status === "planned") return <span className="campaign-row-note">{t("campaigns.chosen", { count: total })}</span>;
  return (
    <span className="campaign-row-progress">
      {campaign.status !== "closed" && <span className="campaign-row-note">{t("campaign.ran", { ran: ranOf(campaign.counts), total })}</span>}
      <CampaignBar counts={campaign.counts} />
    </span>
  );
}

/** What came of a campaign once it ran: how many of its tests failed, or that every test passes; nothing before. */
function Verdict({ campaign }: { readonly campaign: CampaignOverview }): ReactNode {
  if (campaign.status === "planned") return null;
  if (campaign.counts.failed > 0) return <span className="oq-text-ko">{t("executions.failures", { count: campaign.counts.failed })}</span>;
  return campaignVerdict(campaign.counts) === "passes" ? <OutcomeBadge outcome="passed">{t("campaigns.passes")}</OutcomeBadge> : null;
}

/** A campaign in the table: its name, which opens it, and when; its state, its environment, its tests, how far it went and what came of it. */
function CampaignRow({ campaign }: { readonly campaign: CampaignOverview }): ReactNode {
  return (
    <tr className="campaign-row">
      <td>
        <a className="campaign-row-name" href={campaignHref(campaign.id)}>
          {campaign.name}
        </a>
        <span className="campaign-row-when">{campaignWhen(campaign)}</span>
      </td>
      <td>
        <CampaignStatusBadge status={campaign.status} />
      </td>
      <td className="campaign-row-environment">{campaignEnvironment(campaign)}</td>
      <td className="campaign-row-tests">{t("campaign.testCount", { count: campaign.tests.length })}</td>
      <td>
        <Progress campaign={campaign} />
      </td>
      <td className="campaign-row-verdict">
        <Verdict campaign={campaign} />
      </td>
    </tr>
  );
}

/** The views of the campaigns by their state, each with how many it holds, those of no campaign left out. */
function StatusFilters({ campaigns, status }: { readonly campaigns: readonly CampaignOverview[]; readonly status: CampaignStatus | undefined }): ReactNode {
  const counted = CAMPAIGN_VIEWS.map((view) => [view, campaigns.filter((campaign) => campaign.status === view).length] as const).filter(
    ([, count]) => count > 0,
  );
  return (
    <Filters
      label={t("campaigns.filter")}
      items={counted.map(([view, count]) => ({
        label: t(`campaigns.views.${view}`),
        count,
        href: status === view ? hrefTo(CAMPAIGNS_PATH) : hrefTo(CAMPAIGNS_PATH, { status: view }),
        current: status === view,
      }))}
    />
  );
}

/** The campaigns as a table, those of the state chosen only, under the views of their states. */
function CampaignTable({ campaigns, status }: { readonly campaigns: readonly CampaignOverview[]; readonly status: CampaignStatus | undefined }): ReactNode {
  const shown = status === undefined ? campaigns : campaigns.filter((campaign) => campaign.status === status);
  return (
    <>
      <StatusFilters campaigns={campaigns} status={status} />
      <Card padding="none">
        <table className="campaigns-table" aria-label={t("campaigns.title")}>
          <thead>
            <tr>
              <th scope="col">{t("campaigns.columns.name")}</th>
              <th scope="col">{t("campaigns.columns.status")}</th>
              <th scope="col">{t("campaigns.columns.environment")}</th>
              <th scope="col">{t("campaigns.columns.tests")}</th>
              <th scope="col">{t("campaigns.columns.progress")}</th>
              <th scope="col" className="campaign-row-verdict">
                {t("campaigns.columns.verdict")}
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((campaign) => (
              <CampaignRow key={campaign.id} campaign={campaign} />
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

/** How a campaign is made, in three steps: in a note beside the form that plans one, the first being taken; as tiles on the page without a campaign. */
function PlanSteps({ tests, tiles = false }: Pick<CampaignsScreenProps, "tests"> & { readonly tiles?: boolean }): ReactNode {
  const steps: readonly Step[] = [
    {
      title: t("campaigns.steps.form.title"),
      description: tiles ? t("campaigns.steps.form.example") : t("campaigns.steps.form.note"),
      state: tiles ? "todo" : "current",
    },
    {
      title: t("campaigns.steps.tests.title"),
      description: tests === undefined ? t("campaigns.steps.tests.note") : t("campaigns.steps.tests.count", { count: tests }),
      state: "todo",
    },
    { title: t("campaigns.steps.ready.title"), description: tiles ? t("campaigns.steps.ready.short") : t("campaigns.steps.ready.note"), state: "todo" },
  ];
  return <Steps label={t("campaigns.steps.label")} steps={steps} direction={tiles ? "cards" : "down"} />;
}

/** What the page says while the project has no campaign: what one is, the way to plan it, and how it is made. */
function NoCampaign({ tests }: Pick<CampaignsScreenProps, "tests">): ReactNode {
  return (
    <Card>
      <Empty
        title={t("campaigns.empty.title")}
        actions={
          <Button variant="primary" href={hrefTo(CAMPAIGNS_PATH, { panel: "plan" })}>
            {t("campaigns.plan.title")}
          </Button>
        }
      >
        {t("campaigns.empty.note")}
      </Empty>
      <div className="campaign-steps">
        <PlanSteps tests={tests} tiles />
      </div>
    </Card>
  );
}

/**
 * The campaigns of the project, the latest planned first, or what one is while there is none. The head of the page
 * leads to the form that plans one, in a panel its address opens, beside the steps of a campaign.
 */
export function CampaignsScreen({
  project,
  state,
  environments,
  tests,
  planning,
  onPlan,
  planOpen = false,
  status,
  children,
}: CampaignsScreenProps): ReactNode {
  const title = t("campaigns.title");
  const list = state.value;
  const close = hrefTo(CAMPAIGNS_PATH);
  const footer = (
    <>
      <Button href={close}>{t("campaigns.plan.cancel")}</Button>
      <Button variant="primary" type="submit" form={PLAN_FORM} disabled={planning.pending}>
        {planning.pending ? t("campaigns.plan.pending") : t("campaigns.plan.submit")}
      </Button>
    </>
  );
  return (
    <Page
      crumbs={[{ label: project }, { label: title }]}
      title={title}
      hint={t("campaigns.lead")}
      actions={
        <Button variant="primary" href={hrefTo(CAMPAIGNS_PATH, { panel: "plan" })}>
          {t("campaigns.plan.title")}
        </Button>
      }
    >
      {list === undefined ? (
        <EmptyState title={t("campaigns.reading")}>
          <span role="status">{state.unread ?? t("campaigns.readingNote")}</span>
        </EmptyState>
      ) : list.items.length === 0 ? (
        <NoCampaign tests={tests} />
      ) : (
        <CampaignTable campaigns={list.items} status={status} />
      )}
      {children}
      {planOpen && (
        <SidePanel id="campaigns-plan" title={t("campaigns.plan.title")} close={close} footer={footer}>
          <p className="campaign-panel-lead">{t("campaigns.plan.lead")}</p>
          <div className="campaign-plan-steps">
            <PlanSteps tests={tests} />
          </div>
          <PlanForm environments={environments} planning={planning} onPlan={onPlan} />
        </SidePanel>
      )}
    </Page>
  );
}
