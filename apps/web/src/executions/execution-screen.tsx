import { Card, Filters, OutcomeBadge } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import type { CampaignOverview, Execution, ExecutionResult, LaunchRequest, RepositoryTest, Session } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { SpeakerMark } from "../agent/speaker-mark.tsx";
import { hrefTo } from "../routing/route.ts";
import { TestRelaunch, type RelaunchState } from "../tests/test-relaunch.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { ExecutionResults, repositoryTestsOf } from "./execution-results.tsx";
import { ExecutionTiles } from "./execution-tiles.tsx";
import { environmentText, executionDuration, requestOf } from "./execution-text.ts";
import { EXECUTION_VIEWS, openingView, shownIn, type ExecutionView } from "./execution-view.ts";
import { EXECUTIONS_PATH, executionHref } from "./executions-paths.ts";
import { campaignHref } from "../campaigns/campaigns-paths.ts";

/** What the screen of an execution is drawn from. */
export interface ExecutionScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** The identifier of the execution, as the address gives it. */
  readonly id: string;
  /** The sessions of the project the console listed, which name the one that ran the execution. */
  readonly sessions: readonly Session[];
  /** Which of its tests the address asks to show; those it opens on by default. */
  readonly view?: ExecutionView;
  /** The words the address narrows its tests to. */
  readonly search?: string;
  /** Narrows its tests to the words of the search form. */
  readonly onSearch?: FormEventHandler<HTMLFormElement>;
  /** The campaigns of the project, which tell the version the one it was launched for tests; none until they are read. */
  readonly campaigns?: readonly CampaignOverview[];
  /** The tests of the repository, which tell the domain of each; none until they are read. */
  readonly tests?: readonly RepositoryTest[];
  /** What the instance told of the execution. */
  readonly state: PolledState<Execution>;
  /** Where the relaunch of its failures stands. */
  readonly relaunch: RelaunchState;
  /** Runs its failures again, against the environment chosen, if any. */
  readonly onRelaunch: (where: Pick<LaunchRequest, "environment">) => void;
}

/** The tests of the execution that failed. */
const failuresOf = (execution: Execution): readonly ExecutionResult[] => execution.results.filter(({ verdict }) => verdict === "failed");

/**
 * The files of the tests an execution saw fail, each once.
 *
 * @param execution - The execution, once the instance told it.
 * @returns Their paths; none before that.
 */
export function failedPaths(execution: Execution | undefined): readonly string[] {
  return execution === undefined ? [] : [...new Set(failuresOf(execution).map(({ path }) => path))];
}

/** Whether none of the tests the execution ran had run before, against its environment, as far as the instance knows. */
const isFirst = ({ results }: Execution): boolean => results.length > 0 && results.every(({ previous }) => previous === undefined);

/** What ran the execution, in a line, and where it leads: the session that ran it, or the campaign it was launched for. */
function originOf(
  execution: Execution,
  sessions: readonly Session[],
): { readonly text: string; readonly link?: { readonly href: string; readonly label: string } } {
  if (execution.campaignId !== undefined)
    return { text: t("execution.forCampaign"), link: { href: campaignHref(execution.campaignId), label: t("execution.seeCampaign") } };
  if (execution.origin === "manual") return { text: t("execution.manual") };
  if (execution.origin === "schedule") return { text: t("execution.bySchedule") };
  if (execution.sessionId === undefined) return { text: t("execution.noSession") };
  const request = requestOf(execution, sessions);
  return {
    text: request === undefined ? t("execution.bySession") : t("execution.launchedBy", { request }),
    link: { href: hrefTo(`/agent/sessions/${execution.sessionId}`), label: t("execution.seeSession") },
  };
}

/** Where the execution comes from, on a card: what ran it, against which environment, at which version of the tests, whether they ran for the first time, and the way to what ran it. */
function Origin({
  execution,
  sessions,
  campaigns,
}: {
  readonly execution: Execution;
  readonly sessions: readonly Session[];
  readonly campaigns: readonly CampaignOverview[];
}): ReactNode {
  const { text, link } = originOf(execution, sessions);
  const where = environmentText(execution, campaigns);
  const facts = [
    where === undefined ? undefined : t("executions.environment", { name: where }),
    execution.commit === undefined ? undefined : t("execution.commit", { commit: execution.commit.slice(0, 7) }),
    isFirst(execution) ? t("execution.first") : undefined,
  ].filter((fact) => fact !== undefined);
  return (
    <Card>
      <div className="exec-origin">
        {execution.sessionId !== undefined && execution.campaignId === undefined && <SpeakerMark speaker="writer" size="sm" />}
        <span className="exec-origin-text">
          <span className="exec-origin-title">{text}</span>
          {facts.length > 0 && <span className="exec-origin-facts">{facts.join(" · ")}</span>}
        </span>
        {link !== undefined && (
          <a className="exec-origin-link" href={link.href}>
            {link.label}
          </a>
        )}
      </div>
    </Card>
  );
}

/** The environments to choose from, that of the execution first, as long as the configuration declares it. */
const firstOf = (environment: string | undefined, declared: readonly string[]): readonly string[] =>
  declared.toSorted((left, right) => Number(right === environment) - Number(left === environment));

/** The views of the execution, each with how many tests it shows, the one shown marked, then the search that narrows them. */
function Views({
  execution,
  shown,
  search,
  onSearch,
}: {
  readonly execution: Execution;
  readonly shown: ExecutionView;
  readonly search: string;
  readonly onSearch: FormEventHandler<HTMLFormElement> | undefined;
}): ReactNode {
  return (
    <div className="exec-views">
      <Filters
        label={t("execution.views.label")}
        items={EXECUTION_VIEWS.map((view) => ({
          label: t(`execution.views.${view}`),
          count: shownIn(execution.results, view).length,
          href: executionHref(execution.id, view, search),
          current: view === shown,
        }))}
      />
      <form className="exec-search" role="search" onSubmit={onSearch}>
        <input className="oq-input" type="search" name="q" defaultValue={search} aria-label={t("execution.search")} placeholder={t("execution.search")} />
      </form>
    </div>
  );
}

/** What came of the tests of the execution, in a line under its title: whether one failed, how many ran, and how long they took. */
function Summary({ execution }: { readonly execution: Execution }): ReactNode {
  const failures = failuresOf(execution).length;
  return (
    <span className="exec-head-meta">
      {failures > 0 ? (
        <OutcomeBadge outcome="failed">{t("executions.failures", { count: failures })}</OutcomeBadge>
      ) : (
        <OutcomeBadge outcome="passed">{t("executions.sound")}</OutcomeBadge>
      )}
      <span>{t("executions.tests", { count: execution.results.length })}</span>
      <span>{executionDuration(execution)}</span>
    </span>
  );
}

/**
 * The screen of an execution: the figures of its tests, against which environment, where it comes from and at which version,
 * then its tests, those to look at first, or those of another view, narrowed to the words of a search, each leading to what came of it; the files of those that failed run again on demand.
 *
 * @param props - The name of the project, the identifier of the execution, the sessions, and what the instance told.
 * @returns The screen.
 */
export function ExecutionScreen({
  project,
  id,
  sessions,
  view,
  search = "",
  onSearch,
  tests = [],
  campaigns = [],
  state,
  relaunch,
  onRelaunch,
}: ExecutionScreenProps): ReactNode {
  const execution = state.value;
  const shown = view ?? openingView(execution?.results ?? []);
  // The failures of a campaign are launched from it, so that their execution belongs to it.
  const failures = execution === undefined || execution.campaignId !== undefined ? 0 : failuresOf(execution).length;
  const several = { label: t("execution.relaunch", { count: failures }), note: t("execution.relaunchNote") };
  const title = execution === undefined ? id : t("execution.title", { date: dateText(execution.ranAt) });
  return (
    <Page
      crumbs={[
        { label: project },
        { label: t("executions.title"), href: hrefTo(EXECUTIONS_PATH) },
        { label: execution === undefined ? id : dateText(execution.ranAt) },
      ]}
      title={title}
      {...(execution === undefined ? {} : { hint: <Summary execution={execution} /> })}
      {...(failures === 0
        ? {}
        : {
            actions: (
              <TestRelaunch
                state={{ ...relaunch, environments: firstOf(execution?.environment, relaunch.environments) }}
                onLaunch={onRelaunch}
                several={several}
              />
            ),
          })}
    >
      {execution === undefined ? (
        <EmptyState title={t("execution.reading")}>
          <span role="status">{state.unread ?? t("execution.readingNote")}</span>
        </EmptyState>
      ) : (
        <>
          <Origin execution={execution} sessions={sessions} campaigns={campaigns} />
          <ExecutionTiles execution={execution} shown={shown} search={search} />
          {execution.results.length > 0 && <Views execution={execution} shown={shown} search={search} onSearch={onSearch} />}
          <ExecutionResults execution={execution} view={shown} search={search} testOf={repositoryTestsOf(tests)} />
        </>
      )}
    </Page>
  );
}
