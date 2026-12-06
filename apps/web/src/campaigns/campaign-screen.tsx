import { Button, Card, Facts, Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type {
  Campaign,
  CampaignLaunchScope,
  CampaignProgress,
  CampaignResult,
  FinishedTest,
  ListedDefect,
  RepositoryTest,
  TestLaunch,
} from "@open-qa-stack/domain/sessions";
import { campaignCounts } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { resultHref } from "../executions/executions-paths.ts";
import { VerdictBadge } from "../executions/verdicts.tsx";
import { dateText, dayText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { statusName } from "../i18n/vocabulary.ts";
import { hrefTo } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { ApplicationLabel } from "../applications/application-label.tsx";
import { CampaignBlockers, defectOf } from "./campaign-blockers.tsx";
import { CampaignComposer, type ComposerProps } from "./campaign-composer.tsx";
import { CampaignLifecycle } from "./campaign-lifecycle.tsx";
import { CampaignLaunchCard, CampaignProgressCard } from "./campaign-progress.tsx";
import { campaignDays, campaignEnvironment } from "./campaign-text.ts";
import { CampaignStatusBadge } from "./campaign-status.tsx";
import { CampaignVerdictBadge } from "./campaign-verdict.tsx";
import { CAMPAIGNS_PATH } from "./campaigns-paths.ts";

/**
 * A change a person asks of a campaign: fix its tests, launch them all, those that failed or those not run, close it —
 * which asks to be confirmed — or give the closing up.
 */
export type CampaignGesture = "ready" | "launch" | "launch_failed" | "launch_not_run" | "close" | "confirm_close" | "cancel_close";

/** @returns The tests of a campaign a gesture launches: those that failed, those not run, or every one. */
export function launchScopeOf(gesture: CampaignGesture): CampaignLaunchScope | undefined {
  return gesture === "launch_failed" ? "failed" : gesture === "launch_not_run" ? "not_run" : undefined;
}

/** Where the gestures on a campaign stand: the one asked of the instance, a closing to confirm, and why the last one was refused. */
export interface GestureState {
  readonly pending?: CampaignGesture;
  readonly confirming?: boolean;
  readonly refusal?: string;
}

/** What the screen of a campaign needs. */
export interface CampaignScreenProps {
  readonly project: string;
  readonly id: string;
  readonly state: PolledState<CampaignProgress>;
  /** The launch of the tests of this campaign that runs now, with how far it went. */
  readonly launch?: TestLaunch;
  readonly gestures: GestureState;
  /** Asks for a change of the campaign. */
  readonly onGesture: (gesture: CampaignGesture) => void;
  /** The choice of its tests, for a planned campaign; none shows the tests it holds. */
  readonly composer?: ComposerProps;
  /** The tests of the repository, which tell the applications each test of the campaign goes through. */
  readonly tests?: readonly RepositoryTest[];
  /** The defects that keep the campaign from passing. */
  readonly defects?: readonly ListedDefect[];
}

/** The order a person reads the tests of a campaign in: what went wrong first, then what runs, what ran, and what was not run. */
const ORDER: readonly (CampaignResult["verdict"] | "running")[] = ["failed", "flaky", "running", "skipped", "passed", "not_run"];

/** A test of a campaign as the launch that runs tells it: finished, with its verdict, or still to come. */
type LiveResult = CampaignResult & { readonly live?: FinishedTest | "running" };

/** Where a test of a campaign comes in the order a person reads them. */
const rankOf = (result: LiveResult): number => ORDER.indexOf(result.live === "running" ? "running" : (result.live?.verdict ?? result.verdict));

/** The tests of a campaign, the failures first, each with what the launch that runs tells of it. */
function liveResults(results: readonly CampaignResult[], launch: TestLaunch | undefined): LiveResult[] {
  const told: LiveResult[] =
    launch === undefined
      ? [...results]
      : results.map((result) => {
          if (!launch.paths.includes(result.path)) return result;
          const finished = launch.progress?.finished.find(({ path }) => path === result.path);
          return { ...result, live: finished ?? "running" };
        });
  return told.toSorted((left, right) => rankOf(left) - rankOf(right));
}

/**
 * A test of a campaign with what came of it, the defect that keeps it from passing, the applications it goes through
 * and when it ran; it leads to its result when it ran.
 */
function ResultRow({
  result,
  defect,
  applications,
}: {
  readonly result: LiveResult;
  readonly defect: ListedDefect | undefined;
  readonly applications: readonly string[];
}): ReactNode {
  const { live } = result;
  const badge =
    live === "running" ? (
      <Status tone="info">{t("campaign.running")}</Status>
    ) : live !== undefined ? (
      <VerdictBadge verdict={live.verdict} />
    ) : result.verdict === "not_run" ? (
      <Status tone="outline">{statusName("not_run")}</Status>
    ) : (
      <VerdictBadge verdict={result.verdict} />
    );
  const when =
    live === "running"
      ? t("campaign.inLaunch")
      : live !== undefined
        ? t("campaign.justNow")
        : result.ranAt === undefined
          ? t("campaign.notRunYet")
          : dateText(result.ranAt);
  const body = (
    <>
      <span className="campaign-result-verdict">{badge}</span>
      <span className="campaign-result-text">
        <b title={result.path}>{result.title}</b>
        {defect !== undefined && result.verdict === "failed" && live === undefined && (
          <span className="campaign-result-defect oq-text-ko">{t("campaign.blockedBy", { id: defect.id, severity: defect.severity })}</span>
        )}
      </span>
      <span className="campaign-result-applications">
        {applications.map((application) => (
          <ApplicationLabel key={application} id={application} />
        ))}
      </span>
      <span className="campaign-result-when">{when}</span>
    </>
  );
  return result.execution === undefined || live !== undefined ? (
    <div className="campaign-result">{body}</div>
  ) : (
    <a className="campaign-result" href={resultHref(result.execution, result.path)}>
      {body}
    </a>
  );
}

/** A button of a gesture on a campaign, which says so while the instance is asked it. */
function GestureButton({
  gesture,
  label,
  variant = "secondary",
  disabled,
  gestures,
  onGesture,
}: {
  readonly gesture: CampaignGesture;
  readonly label: string;
  readonly variant?: "primary" | "secondary" | "danger" | "ghost";
  readonly disabled: boolean;
  readonly gestures: GestureState;
  readonly onGesture: (gesture: CampaignGesture) => void;
}): ReactNode {
  return (
    <Button variant={variant} disabled={disabled || gestures.pending !== undefined} onClick={() => onGesture(gesture)}>
      {gestures.pending === gesture ? t("campaign.pending") : label}
    </Button>
  );
}

/** What the gestures on a campaign need to know of it. */
interface GestureContext {
  readonly progress: CampaignProgress;
  readonly launch: TestLaunch | undefined;
  readonly gestures: GestureState;
  readonly onGesture: (gesture: CampaignGesture) => void;
}

/** The button of a gesture on a campaign, disabled when its state does not allow it now. */
function gestureOf({ progress, launch, gestures, onGesture }: GestureContext, unfixable = false) {
  // While a launch of it runs, the campaign takes no other launch, and is not closed: its results are not fixed yet.
  const waits = (gesture: CampaignGesture): boolean =>
    launch !== undefined && (gesture.startsWith("launch") || gesture === "close" || gesture === "confirm_close");
  return (gesture: CampaignGesture, label: string, variant?: "primary" | "secondary" | "danger" | "ghost"): ReactNode => (
    <GestureButton
      key={gesture}
      gesture={gesture}
      label={label}
      {...(variant === undefined ? {} : { variant })}
      disabled={waits(gesture) || (gesture === "ready" && (unfixable || progress.campaign.tests.length === 0))}
      gestures={gestures}
      onGesture={onGesture}
    />
  );
}

/** What closes a campaign that runs, which asks to be confirmed. */
function Closing(context: GestureContext): ReactNode {
  const button = gestureOf(context);
  if (context.gestures.confirming === true)
    return (
      <div className="campaign-confirm" role="group" aria-label={t("campaign.closeQuestion")}>
        <span className="campaign-confirm-question">{t("campaign.closeQuestion")}</span>
        {button("cancel_close", t("campaign.cancel"), "ghost")}
        {button("confirm_close", t("campaign.confirmClose"), "danger")}
      </div>
    );
  return button("close", t("campaign.close"));
}

/** What a campaign says under its name: its state, then where it runs, its days and who answers for it; while planned, the day it was planned; once closed, its verdict. */
function Said({ campaign, counts }: { readonly campaign: Campaign; readonly counts: ReturnType<typeof campaignCounts> }): ReactNode {
  const parts =
    campaign.status === "planned"
      ? [t("campaign.plannedOn", { day: dayText(campaign.createdAt) })]
      : [campaignEnvironment(campaign), campaignDays(campaign), campaign.owner].filter((part) => part !== undefined);
  return (
    <span className="campaign-said">
      <CampaignStatusBadge status={campaign.status} />
      {campaign.status === "closed" && <CampaignVerdictBadge counts={counts} />}
      {parts.map((part) => (
        <span key={part}>{part}</span>
      ))}
    </span>
  );
}

/** What was said of a planned campaign: where it runs, the version it tests, its days, who answers for it and what it is for; what was not said is left out. */
function PlannedFacts({ campaign }: { readonly campaign: Campaign }): ReactNode {
  const said = [
    [t("campaign.environment"), campaign.environment],
    [t("campaigns.details.targetVersion"), campaign.targetVersion],
    [t("campaigns.details.days"), campaignDays(campaign)],
    [t("campaigns.details.owner"), campaign.owner],
    [t("campaigns.details.objective"), campaign.objective],
  ] as const;
  return (
    <Card>
      <Facts direction="across" items={said.filter(([, value]) => value !== undefined).map(([term, value]) => ({ term, value }))} />
    </Card>
  );
}

/** The tests of a campaign that left its planning: how many were fixed and when, what relaunches some of them, then each with what came of it. */
function Results({
  context,
  tests,
  defects,
}: {
  readonly context: GestureContext;
  readonly tests: readonly RepositoryTest[];
  readonly defects: readonly ListedDefect[];
}): ReactNode {
  const { campaign, results } = context.progress;
  const counts = campaignCounts(results);
  const button = gestureOf(context);
  const fixed = campaign.readyAt === undefined ? undefined : dayText(campaign.readyAt);
  return (
    <Card
      padding="none"
      title={t("campaign.tests")}
      description={fixed === undefined ? t("campaign.testCount", { count: results.length }) : t("campaign.fixedOn", { count: results.length, day: fixed })}
      actions={
        campaign.status === "in_progress" && (
          <>
            {counts.not_run > 0 && button("launch_not_run", t("campaign.launchNotRun", { count: counts.not_run }), counts.failed > 0 ? "secondary" : "primary")}
            {counts.failed > 0 && button("launch_failed", t("campaign.launchFailed", { count: counts.failed }), "primary")}
          </>
        )
      }
    >
      <div className="campaign-results" aria-label={t("campaign.tests")} role="list">
        {liveResults(results, context.launch).map((result) => (
          <div role="listitem" key={`${result.path}:${result.title}`}>
            <ResultRow
              result={result}
              defect={defectOf(result, defects)}
              applications={tests.find(({ path, title }) => path === result.path && title === result.title)?.applications ?? []}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * A campaign. While planned: what was said of it, then the choice of its tests and the bar that fixes them. Once its
 * tests are fixed: how far it went, the launch that runs and what keeps it from passing side by side, its tests with
 * what came of each, then its life up to what closes it.
 */
export function CampaignScreen({ project, id, state, launch, gestures, onGesture, composer, tests = [], defects = [] }: CampaignScreenProps): ReactNode {
  const progress = state.value;
  const name = progress?.campaign.name ?? id;
  const crumbs = [{ label: project }, { label: t("campaigns.title"), href: hrefTo(CAMPAIGNS_PATH) }, { label: name }];
  if (progress === undefined)
    return (
      <Page crumbs={crumbs} title={name}>
        <EmptyState title={t("campaign.reading")}>
          <span role="status">{state.unread ?? t("campaign.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  const { campaign, results } = progress;
  const counts = campaignCounts(results);
  const context: GestureContext = { progress, launch, gestures, onGesture };
  const button = gestureOf(context, composer?.changed === true);
  const refusal = gestures.refusal !== undefined && (
    <p className="campaign-refusal" role="alert">
      {gestures.refusal}
    </p>
  );
  if (campaign.status === "planned")
    return (
      <Page crumbs={crumbs} title={name} hint={<Said campaign={campaign} counts={counts} />}>
        <PlannedFacts campaign={campaign} />
        {refusal}
        {composer === undefined ? (
          <EmptyState title={t("campaign.noTest")}>{t("campaign.noTestNote")}</EmptyState>
        ) : (
          <CampaignComposer {...composer} fix={button("ready", t("campaign.ready"), "primary")} />
        )}
      </Page>
    );
  return (
    <Page
      crumbs={crumbs}
      title={name}
      hint={<Said campaign={campaign} counts={counts} />}
      actions={
        campaign.status === "ready"
          ? button("launch", t("campaign.launch"), "primary")
          : campaign.status === "in_progress"
            ? button("launch", t("campaign.relaunch"), counts.failed > 0 || counts.not_run > 0 ? "secondary" : "primary")
            : undefined
      }
    >
      {refusal}
      {results.length === 0 ? (
        <EmptyState title={t("campaign.noTest")}>{t("campaign.noTestNote")}</EmptyState>
      ) : (
        <>
          <div className="campaign-summaries">
            <CampaignProgressCard counts={counts} />
            {launch !== undefined && <CampaignLaunchCard launch={launch} />}
            {/* While a launch of it runs, its failures may be running again: what keeps it from passing waits for its end. */}
            {launch === undefined && <CampaignBlockers results={results} defects={defects} />}
          </div>
          <Results context={context} tests={tests} defects={defects} />
        </>
      )}
      <CampaignLifecycle campaign={campaign} {...(campaign.status === "in_progress" ? { close: <Closing {...context} /> } : {})} />
    </Page>
  );
}
