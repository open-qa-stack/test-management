import { Button, Card, FilterSelect, Filters, ListRow, OutcomeBadge, OutcomeBar, OutcomeIcon, Score, Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import {
  EXECUTION_ORIGINS,
  type CampaignOverview,
  type Execution,
  type ExecutionList,
  type ExecutionOutcome,
  type ExecutionResult,
  type RepositoryTest,
  type Session,
  type TestLaunch,
} from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { ApplicationLabel } from "../applications/application-label.tsx";
import { SpeakerMark } from "../agent/speaker-mark.tsx";
import { dateText, dayText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { originName, statusCount } from "../i18n/vocabulary.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { campaignHref } from "../campaigns/campaigns-paths.ts";
import { hrefTo } from "../routing/route.ts";
import { TESTS_PATH } from "../tests/tests-paths.ts";
import { LaunchAdvance } from "./launch-advance.tsx";
import { repositoryTestsOf, type RepositoryTestOf } from "./execution-results.tsx";
import { campaignText, environmentText, executionDuration, launchOrigin, launchText } from "./execution-text.ts";
import { EXECUTION_PERIODS } from "./execution-period.ts";
import { EXECUTIONS_SIZES, executionHref, executionsHref, resultHref, RUNNING_PATH, type ExecutionsFilter } from "./executions-paths.ts";
import { failureText } from "./failure-note.tsx";

/** The outcomes a person narrows the executions to, every one first. */
const OUTCOMES: readonly (ExecutionOutcome | undefined)[] = [undefined, "failing", "passing"];

/** What the person does on the screen of the executions: narrow them to an origin, to a campaign or to a period, and choose how many a page holds, each given the value chosen, empty for every one. */
export interface ExecutionsControls {
  readonly origin: (value: string) => void;
  readonly campaign: (value: string) => void;
  readonly size: (value: string) => void;
  readonly period: (value: string) => void;
}

/** What the screen of the executions is drawn from. */
export interface ExecutionsScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** What the address narrows the executions to. */
  readonly filter: ExecutionsFilter;
  /** The execution the page starts after, as the address gives it. */
  readonly before?: string;
  /** The sessions of the project the console listed, which name what an execution ran. */
  readonly sessions: readonly Session[];
  /** The campaigns of the project the console listed, which name the one an execution was launched for; none until they are read. */
  readonly campaigns?: readonly CampaignOverview[];
  /** The tests of the repository, which tell the application of each test; none until they are read. */
  readonly tests?: readonly RepositoryTest[];
  /** What the instance told of the page. */
  readonly state: PolledState<ExecutionList>;
  readonly controls: ExecutionsControls;
  /** The launch of tests that runs, when one does. */
  readonly running?: TestLaunch;
  /** The moment the executions are grouped by day from; the moment of drawing by default. */
  readonly now?: Date;
}

/** Whether a page shows a launch that runs: the first one, narrowed to nothing the launch is not; what comes of its tests is not known yet. */
function showsRunning({ campaign }: TestLaunch, filter: ExecutionsFilter, before: string | undefined): boolean {
  return (
    before === undefined &&
    filter.outcome === undefined &&
    (filter.origin ?? launchOrigin(campaign)) === launchOrigin(campaign) &&
    (filter.campaign === undefined || filter.campaign === campaign)
  );
}

/** The launch of tests that runs, which leads to its screen: when it started, where from, against which environment, and how far it went. */
function Running({ launch, campaigns }: { readonly launch: TestLaunch; readonly campaigns: readonly CampaignOverview[] }): ReactNode {
  return (
    <Card padding="lg">
      <a className="exec-running" href={hrefTo(RUNNING_PATH)}>
        <Status tone="info">{t("running.badge")}</Status>
        <span className="exec-running-what">
          <b>{dateText(launch.startedAt)}</b>
          <span className="exec-card-meta">{launchText(launch, campaigns)}</span>
        </span>
        <LaunchAdvance launch={launch} />
      </a>
    </Card>
  );
}

/**
 * The filters of the executions: their outcome, each an address; then the lists that narrow them to an origin, to a
 * campaign when there is one, and to a period, each naming its choice.
 */
function ExecutionFilters({
  filter,
  controls,
  campaigns,
}: {
  readonly filter: ExecutionsFilter;
  readonly controls: ExecutionsControls;
  readonly campaigns: readonly CampaignOverview[];
}): ReactNode {
  return (
    <Filters
      label={t("executions.outcomeFilter")}
      items={OUTCOMES.map((outcome) => ({
        label: t(`executions.outcomes.${outcome ?? "all"}`),
        href: executionsHref({ ...filter, outcome }),
        current: filter.outcome === outcome,
      }))}
    >
      <FilterSelect
        label={t("executions.columns.origin")}
        value={filter.origin ?? ""}
        onChange={controls.origin}
        choices={[{ value: "", label: t("executions.allOrigins") }, ...EXECUTION_ORIGINS.map((origin) => ({ value: origin, label: originName(origin) }))]}
      />
      {campaigns.length > 0 && (
        <FilterSelect
          label={t("executions.campaignFilter")}
          value={filter.campaign ?? ""}
          onChange={controls.campaign}
          choices={[{ value: "", label: t("executions.allCampaigns") }, ...campaigns.map(({ id, name }) => ({ value: id, label: name }))]}
        />
      )}
      <FilterSelect
        label={t("executions.periodFilter")}
        value={filter.period ?? ""}
        onChange={controls.period}
        choices={[
          { value: "", label: t("executions.periods.all") },
          ...EXECUTION_PERIODS.map((period) => ({ value: period, label: t(`executions.periods.${period}`) })),
        ]}
      />
    </Filters>
  );
}

/** What ran an execution: the campaign it was launched for, leading to it, or the session, leading to it, with the mark of the agent; or where it comes from alone. */
function Origin({
  execution,
  sessions,
  campaigns,
}: {
  readonly execution: Execution;
  readonly sessions: readonly Session[];
  readonly campaigns: readonly CampaignOverview[];
}): ReactNode {
  const session = sessions.find(({ id }) => id === execution.sessionId);
  if (execution.campaignId !== undefined)
    return (
      <span className="exec-card-origin">
        {originName(execution.origin)} · <a href={campaignHref(execution.campaignId)}>{campaignText(execution, campaigns)}</a>
      </span>
    );
  if (session === undefined) return <span className="exec-card-origin">{originName(execution.origin)}</span>;
  return (
    <span className="exec-card-origin">
      <SpeakerMark speaker="writer" size="sm" />
      <span className="exec-card-request">
        {originName(execution.origin)} · <a href={hrefTo(`/agent/sessions/${session.id}`)}>« {session.request} »</a>
      </span>
    </span>
  );
}

/** A test of an execution that failed, as a line that leads to what came of it: why it failed, its title, its application. */
function Failure({
  execution,
  result,
  testOf,
}: {
  readonly execution: Execution;
  readonly result: ExecutionResult;
  readonly testOf: RepositoryTestOf;
}): ReactNode {
  const why = result.failure === undefined ? undefined : failureText(result.failure);
  const application = testOf(result)?.applications[0];
  return (
    <ListRow
      flush
      chevron={false}
      href={resultHref(execution.id, result.path)}
      leading={<OutcomeIcon outcome="failed" />}
      title={result.title}
      {...(why === undefined ? {} : { description: why })}
      {...(application === undefined ? {} : { trailing: <ApplicationLabel id={application} /> })}
    />
  );
}

/**
 * An execution, on a card: whether a test of it failed, when it ran, what ran it — the session, leading to it, or the
 * campaign —, where, how many tests and how long; how many passed of all, with a bar of what came of them; each test
 * that failed, leading to what came of it; then the way to its failures and to each of its tests.
 */
function ExecutionCard({
  execution,
  sessions,
  campaigns,
  testOf,
}: {
  readonly execution: Execution;
  readonly sessions: readonly Session[];
  readonly campaigns: readonly CampaignOverview[];
  readonly testOf: RepositoryTestOf;
}): ReactNode {
  const count = (verdict: ExecutionResult["verdict"]): number => execution.results.filter((result) => result.verdict === verdict).length;
  const failures = execution.results.filter(({ verdict }) => verdict === "failed");
  const total = execution.results.length;
  const where = environmentText(execution, campaigns);
  const counted = (["passed", "flaky", "skipped", "failed"] as const).filter((verdict) => count(verdict) > 0);
  return (
    <Card padding="lg">
      <section className="exec-card" aria-labelledby={`execution-${execution.id}`}>
        <span className="exec-card-head">
          {failures.length > 0 ? (
            <OutcomeBadge outcome="failed">{t("executions.failures", { count: failures.length })}</OutcomeBadge>
          ) : (
            <OutcomeBadge outcome="passed">{t("executions.sound")}</OutcomeBadge>
          )}
          <a id={`execution-${execution.id}`} className="exec-date" href={executionHref(execution.id)}>
            {dateText(execution.ranAt)}
          </a>
        </span>
        <Origin execution={execution} sessions={sessions} campaigns={campaigns} />
        <span className="exec-card-meta">
          {[
            ...(where === undefined ? [] : [t("executions.environment", { name: where })]),
            t("executions.tests", { count: total }),
            executionDuration(execution),
          ].join(" · ")}
        </span>
        {total > 0 && (
          <span className="exec-card-score">
            <Score value={count("passed")} note={t("executions.score", { count: total })} />
            <OutcomeBar
              passed={count("passed")}
              failed={failures.length}
              notRun={total - count("passed") - failures.length}
              label={counted.map((verdict) => statusCount(verdict, count(verdict))).join(", ")}
            />
          </span>
        )}
      </section>
      {failures.length > 0 && (
        <div className="exec-card-failures">
          {failures.map((result, rank) => (
            <Failure key={rank} execution={execution} result={result} testOf={testOf} />
          ))}
        </div>
      )}
      <div className="exec-card-actions">
        {failures.length > 0 && (
          <Button variant="primary" href={executionHref(execution.id)}>
            {t("executions.seeFailures", { count: failures.length })}
          </Button>
        )}
        <Button href={executionHref(execution.id, "all")}>{t("executions.byTest", { count: total })}</Button>
      </div>
    </Card>
  );
}

/** The day an execution ran, in the words of the person: today, yesterday, or the day itself. */
function dayOf(iso: string, now: Date): string {
  const day = (date: Date): string => date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const ran = day(new Date(iso));
  return ran === day(now) ? t("executions.days.today") : ran === day(yesterday) ? t("executions.days.yesterday") : dayText(iso);
}

/** The executions of the page, under the day each ran, then which of them it shows and the links to the latest ones and to the older ones. */
function Table({
  page,
  filter,
  before,
  sessions,
  campaigns,
  tests,
  controls,
  now,
}: {
  readonly page: ExecutionList;
  readonly filter: ExecutionsFilter;
  readonly before: string | undefined;
  readonly sessions: readonly Session[];
  readonly campaigns: readonly CampaignOverview[];
  readonly tests: readonly RepositoryTest[];
  readonly controls: ExecutionsControls;
  readonly now: Date;
}): ReactNode {
  const testOf = repositoryTestsOf(tests);
  const days = [...new Set(page.items.map((execution) => dayOf(execution.ranAt, now)))].map(
    (day) => [day, page.items.filter((execution) => dayOf(execution.ranAt, now) === day)] as const,
  );
  return (
    <>
      {days.map(([day, executions]) => (
        <section key={day} className="exec-day" aria-label={day}>
          <h2 className="exec-day-title">{day}</h2>
          {executions.map((execution) => (
            <ExecutionCard key={execution.id} execution={execution} sessions={sessions} campaigns={campaigns} testOf={testOf} />
          ))}
        </section>
      ))}
      <nav className="exec-pages" aria-label={t("executions.pages")}>
        <span className="exec-range">{t("executions.range", { first: page.start + 1, last: page.start + page.items.length, total: page.total })}</span>
        {before !== undefined && (
          <Button size="sm" href={executionsHref(filter)}>
            ← {t("executions.newest")}
          </Button>
        )}
        {page.next !== undefined && (
          <Button size="sm" href={executionsHref(filter, page.next)}>
            {t("executions.older")} →
          </Button>
        )}
        <FilterSelect
          label={t("executions.sizeFilter")}
          value={filter.size ?? ""}
          onChange={controls.size}
          choices={EXECUTIONS_SIZES.map((size, rank) => ({ value: rank === 0 ? "" : size, label: t("executions.perPage", { size }) }))}
        />
      </nav>
    </>
  );
}

/**
 * The screen of the executions of tests the instance keeps: a page of them, the latest first, under the day each ran,
 * narrowed to an outcome, an origin, a campaign and a period the address keeps, the launch that runs first, each a
 * card that tells its failures and leads to its screen; and the way to launch the tests.
 *
 * @param props - The name of the project, the filter and the page the address asks for, the sessions, the campaigns, the tests, what the instance told, and what the person does.
 * @returns The screen.
 */
export function ExecutionsScreen({
  project,
  filter,
  before,
  sessions,
  campaigns = [],
  tests = [],
  state,
  controls,
  running,
  now = new Date(),
}: ExecutionsScreenProps): ReactNode {
  const title = t("executions.title");
  const page = state.value;
  const narrowed =
    filter.outcome !== undefined || filter.origin !== undefined || filter.campaign !== undefined || filter.period !== undefined || before !== undefined;
  const launch = running !== undefined && showsRunning(running, filter, before) && <Running launch={running} campaigns={campaigns} />;
  return (
    <Page
      crumbs={[{ label: project }, { label: title }]}
      title={title}
      actions={
        <span className="exec-launch">
          <Button variant="primary" icon="play" href={hrefTo(TESTS_PATH)}>
            {t("executions.launch")}
          </Button>
        </span>
      }
      {...(page === undefined || (page.items.length === 0 && !narrowed) ? {} : { hint: t("executions.lead") })}
    >
      {page === undefined ? (
        <EmptyState title={t("executions.reading")}>
          <span role="status">{state.unread ?? t("executions.readingNote")}</span>
        </EmptyState>
      ) : page.items.length === 0 && !narrowed ? (
        launch || <EmptyState title={t("executions.none")}>{t("executions.noneNote")}</EmptyState>
      ) : (
        <>
          <ExecutionFilters filter={filter} controls={controls} campaigns={campaigns} />
          {launch}
          {page.items.length === 0 ? (
            <EmptyState title={t("executions.noMatch")}>{t("executions.noMatchNote")}</EmptyState>
          ) : (
            <Table page={page} filter={filter} before={before} sessions={sessions} campaigns={campaigns} tests={tests} controls={controls} now={now} />
          )}
        </>
      )}
    </Page>
  );
}
