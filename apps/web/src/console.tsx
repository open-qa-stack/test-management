import type { FormEvent, ReactNode } from "react";
import type { Project, Session } from "@open-qa-stack/domain/sessions";
import { AgentHomePage } from "./agent/agent-home-page.tsx";
import type { Opening } from "./agent/console-state.ts";
import type { LiveSession } from "./agent/live-session.ts";
import { SessionScreen } from "./agent/session-screen.tsx";
import { CampaignPage } from "./campaigns/campaign-page.tsx";
import { isCampaignStatus } from "./campaigns/campaigns-screen.tsx";
import { CampaignsPage } from "./campaigns/campaigns-page.tsx";
import { ApplicationsPage } from "./applications/applications-page.tsx";
import { ConfigurationPage } from "./configuration/configuration-page.tsx";
import { DiscoveryPage } from "./discovery/discovery-page.tsx";
import { isExecutionPeriod } from "./executions/execution-period.ts";
import { ExecutionPage } from "./executions/execution-page.tsx";
import { EXECUTION_ORIGINS, type ExecutionOrigin } from "@open-qa-stack/domain/sessions";
import { isExecutionView, type ExecutionView } from "./executions/execution-view.ts";
import { executionsHref, isExecutionsSize, type ExecutionsFilter } from "./executions/executions-paths.ts";
import { ExecutionsPage } from "./executions/executions-page.tsx";
import { LaunchPage } from "./executions/launch-page.tsx";
import { isLaunchScope, type LaunchScope } from "./executions/launch-selection.ts";
import { ResultPage } from "./executions/result-page.tsx";
import { TracePage } from "./executions/trace-page.tsx";
import { KnowledgePage } from "./knowledge/knowledge-page.tsx";
import { TestPage } from "./tests/test-page.tsx";
import { TestsPage } from "./tests/tests-page.tsx";
import { ReviewPage } from "./review/review-page.tsx";
import { DefectsPage } from "./defects/defects-page.tsx";
import { BlocksPage } from "./blocks/blocks-page.tsx";
import { JourneyPage } from "./journeys/journey-page.tsx";
import { BrowserPage } from "./browser/browser-page.tsx";
import { MemoryPage } from "./memory/memory-page.tsx";
import { MorePage } from "./shell/more-page.tsx";
import { hrefTo, type Route } from "./routing/route.ts";
import { t } from "./i18n/i18n.ts";
import { nameApplications } from "./applications/application-names.ts";
import { busyOf } from "./shell/agents-mark.tsx";
import { Shell, type ShellMenu } from "./shell/shell.tsx";
import type { MenuCounts } from "./shell/navigation.ts";
import { EmptyState } from "@open-qa-stack/ui";
import { Page } from "./ui/page.tsx";

/** What the console is drawn from. */
export interface ConsoleProps {
  /** Where the console is. */
  readonly route: Route;
  /** The project, once the API described it. */
  readonly project?: Project;
  /** The sessions of the project, the latest first; `undefined` before the API listed them. */
  readonly sessions?: readonly Session[];
  /** Why the API could not list the sessions, when it answered so. */
  readonly unlisted?: string;
  /** Whether the instance could not be reached when last called. */
  readonly unreachable?: boolean;
  /** The session the route opens, once the API told it. */
  readonly live?: LiveSession;
  /** Whether the instance said it keeps no session of the name the route opens. */
  readonly missing?: boolean;
  /** Where the opening of a session is; nothing asked by default. */
  readonly opening?: Opening;
  /** Opens the session the form of the entry asks for. */
  readonly onOpen?: (event: FormEvent<HTMLFormElement>) => void;
  /** Reads the project again once the configuration, which names its applications, was saved. */
  readonly onConfigured?: () => void;
  /** The menu of a wide screen, which the person folds and unfolds. */
  readonly menu?: ShellMenu;
  /** What the menu counts beside its entries, once the instance told it. */
  readonly counts?: MenuCounts;
}

/**
 * What the console shows: the entry of the agent, a session, the wait for one that is being read, or a page
 * that says the instance keeps no such session, or that the address leads nowhere.
 */
type Shown =
  | {
      readonly screen:
        | "entry"
        | "configuration"
        | "discovery"
        | "applications"
        | "knowledge"
        | "tests"
        | "review"
        | "defects"
        | "blocks"
        | "browser"
        | "memory"
        | "more"
        | "campaigns"
        | "no_session"
        | "nowhere";
    }
  | { readonly screen: "campaign"; readonly id: string }
  | { readonly screen: "running"; readonly scope?: LaunchScope }
  | { readonly screen: "executions"; readonly filter: ExecutionsFilter; readonly before?: string }
  | { readonly screen: "execution"; readonly id: string; readonly view?: ExecutionView; readonly search?: string }
  | { readonly screen: "result"; readonly id: string; readonly path: string; readonly step?: number }
  | { readonly screen: "trace"; readonly id: string; readonly path: string }
  | { readonly screen: "test"; readonly path: string }
  | { readonly screen: "journey"; readonly path: string }
  | { readonly screen: "session"; readonly live: LiveSession }
  | { readonly screen: "opening"; readonly id: string };

/** The words of each screen that says what stands in place of a session, by the screen. */
const NOTICES = { opening: "opening", no_session: "noSession", nowhere: "nowhere" } as const;

/** The title of a screen that has one of its own; a session is titled by what was asked. */
function titleOf(screen: Exclude<Shown["screen"], "session">): string {
  return t(`console.titles.${screen}`);
}

/**
 * The session a route opens.
 *
 * @param route - The route.
 * @returns The identifier at `/agent/sessions/<id>`; `undefined` for any other route.
 */
export function sessionAt(route: Route): string | undefined {
  const [section, part, id, ...rest] = route.path;
  return section === "agent" && part === "sessions" && id !== undefined && rest.length === 0 ? id : undefined;
}

/**
 * Tells whether a route opens the entry of the agent.
 *
 * @param route - The route.
 * @returns Whether it is the home, or the address of the agent.
 */
export function isEntry(route: Route): boolean {
  return route.path.length === 0 || (route.path.length === 1 && route.path[0] === "agent");
}

/** The step of a test an address asks to show, when it names one by its number, from 1. */
function stepOf(step: string | undefined): { readonly step?: number } {
  return step !== undefined && /^[1-9]\d{0,3}$/.test(step) ? { step: Number(step) } : {};
}

/** What a page of the executions is narrowed to, of what the address names that the console knows. */
function filterOf({ outcome, origin, campaign, period, size }: Route["query"]): ExecutionsFilter {
  return {
    ...(outcome === "failing" || outcome === "passing" ? { outcome } : {}),
    ...(EXECUTION_ORIGINS.some((known) => known === origin) ? { origin: origin as ExecutionOrigin } : {}),
    ...(given(campaign) ? { campaign } : {}),
    ...(isExecutionPeriod(period) ? { period } : {}),
    ...(isExecutionsSize(size) ? { size } : {}),
  };
}

/** A value the address gives, when it is not empty. */
function given(value: string | undefined): value is string {
  return value !== undefined && value !== "";
}

/**
 * Tells whether a route opens the trace of a test, which takes the whole window.
 *
 * @param route - The route.
 * @returns Whether it is the address of the screen of a trace.
 */
export function isTrace(route: Route): boolean {
  return route.path.length === 2 && route.path[0] === "executions" && route.path[1] === "trace";
}

/** The screen of the executions an address under `/executions` opens: their list, one of them, what came of a test in one, or its trace. */
function executionsShown(part: string | undefined, query: Route["query"]): Shown | undefined {
  const { id, path, before, view, q: search } = query;
  if (part === undefined) return { screen: "executions", filter: filterOf(query), ...(given(before) ? { before } : {}) };
  if (part === "running") return { screen: "running", ...(isLaunchScope(query["scope"]) ? { scope: query["scope"] } : {}) };
  if (part === "view" && given(id)) return { screen: "execution", id, ...(isExecutionView(view) ? { view } : {}), ...(given(search) ? { search } : {}) };
  if (part === "result" && given(id) && given(path)) return { screen: "result", id, path, ...stepOf(query["step"]) };
  if (part === "trace" && given(id) && given(path)) return { screen: "trace", id, path };
  return undefined;
}

/** What the console shows: a session once the API told the one the route opens, a wait until it did or said it keeps none. */
function shownOf({ route, live, missing = false }: ConsoleProps): Shown {
  if (isEntry(route)) return { screen: "entry" };
  if (route.path.length === 1 && route.path[0] === "configuration") return { screen: "configuration" };
  if (route.path.length === 1 && route.path[0] === "discovery") return { screen: "discovery" };
  if (route.path[0] === "applications" && route.path.length <= 2) return { screen: "applications" };
  if (route.path[0] === "knowledge" && route.path.length <= 2) return { screen: "knowledge" };
  if (route.path.length === 1 && route.path[0] === "tests") return { screen: "tests" };
  if (route.path.length === 1 && route.path[0] === "review") return { screen: "review" };
  if (route.path.length === 1 && route.path[0] === "defects") return { screen: "defects" };
  if (route.path.length === 1 && route.path[0] === "blocks") return { screen: "blocks" };
  const journey = route.query["path"];
  if (route.path.length === 2 && route.path[0] === "blocks" && route.path[1] === "journey" && given(journey)) return { screen: "journey", path: journey };
  if (route.path.length === 1 && route.path[0] === "browser") return { screen: "browser" };
  if (route.path.length === 1 && route.path[0] === "memory") return { screen: "memory" };
  if (route.path.length === 1 && route.path[0] === "more") return { screen: "more" };
  if (route.path.length === 1 && route.path[0] === "campaigns") return { screen: "campaigns" };
  const campaign = route.query["id"];
  if (route.path.length === 2 && route.path[0] === "campaigns" && route.path[1] === "view" && given(campaign)) return { screen: "campaign", id: campaign };
  const executions = route.path[0] === "executions" && route.path.length <= 2 ? executionsShown(route.path[1], route.query) : undefined;
  if (executions !== undefined) return executions;
  const test = route.query["path"];
  if (route.path.length === 2 && route.path[0] === "tests" && route.path[1] === "view" && given(test)) return { screen: "test", path: test };
  const id = sessionAt(route);
  if (id === undefined) return { screen: "nowhere" };
  if (live?.script.id === id) return { screen: "session", live };
  return missing ? { screen: "no_session" } : { screen: "opening", id };
}

/**
 * The title of the page, as the browser names its tab and its history.
 *
 * @param props - The route, and what the API told.
 * @returns The title of the screen the console shows, then the name of the product.
 */
export function documentTitleOf(props: ConsoleProps): string {
  const shown = shownOf(props);
  return `${shown.screen === "session" ? shown.live.script.title : titleOf(shown.screen)} · Open QA Stack`;
}

/** The screen of a route: the entry of the agent, a session, the configuration, the knowledge, or a page that says where the address leads. */
function Screen(props: ConsoleProps): ReactNode {
  const { route, project, sessions, unlisted, opening = { state: "idle" }, onOpen, onConfigured } = props;
  const listed = sessions ?? [];
  const name = project?.name ?? t("console.project");
  // Every screen names an application as the project does; drawing the screen again names it anew.
  nameApplications(project?.applications ?? []);
  const shown = shownOf(props);
  switch (shown.screen) {
    case "entry":
      return (
        <AgentHomePage
          project={name}
          opening={opening}
          all={route.query["sessions"] === "all"}
          {...(route.query["request"] === undefined ? {} : { request: route.query["request"] })}
          {...(sessions === undefined ? {} : { sessions })}
          {...(unlisted === undefined ? {} : { unlisted })}
          {...(onOpen === undefined ? {} : { onOpen })}
        />
      );
    case "session":
      return <SessionScreen route={route} live={shown.live} project={name} />;
    case "configuration":
      return <ConfigurationPage project={name} route={route} {...(onConfigured === undefined ? {} : { onSaved: onConfigured })} />;
    case "discovery":
      return <DiscoveryPage project={name} route={route} />;
    case "applications":
      return <ApplicationsPage project={name} route={route} {...(onConfigured === undefined ? {} : { onSaved: onConfigured })} />;
    case "knowledge":
      return <KnowledgePage project={name} route={route} />;
    case "tests":
      return <TestsPage project={name} route={route} />;
    case "review":
      return <ReviewPage project={name} route={route} />;
    case "defects":
      return <DefectsPage project={name} route={route} />;
    case "blocks":
      return <BlocksPage project={name} route={route} />;
    case "browser":
      return <BrowserPage project={name} route={route} />;
    case "memory":
      return <MemoryPage project={name} route={route} />;
    case "more":
      return <MorePage project={name} />;
    case "journey":
      return <JourneyPage key={shown.path} path={shown.path} route={route} />;
    case "test":
      return <TestPage key={shown.path} project={name} path={shown.path} route={route} />;
    case "campaigns":
      return (
        <CampaignsPage
          project={name}
          panel={route.query["panel"] === "plan" || route.query["panel"] === "schedule" ? route.query["panel"] : undefined}
          status={isCampaignStatus(route.query["status"]) ? route.query["status"] : undefined}
        />
      );
    case "campaign":
      return <CampaignPage key={shown.id} project={name} id={shown.id} />;
    case "executions":
      return (
        <ExecutionsPage
          key={executionsHref(shown.filter, shown.before)}
          project={name}
          sessions={listed}
          filter={shown.filter}
          {...(shown.before === undefined ? {} : { before: shown.before })}
        />
      );
    case "running":
      return <LaunchPage project={name} {...(shown.scope === undefined ? {} : { scope: shown.scope })} />;
    case "execution":
      return (
        <ExecutionPage
          key={shown.id}
          project={name}
          id={shown.id}
          sessions={listed}
          {...(shown.view === undefined ? {} : { view: shown.view })}
          {...(shown.search === undefined ? {} : { search: shown.search })}
        />
      );
    case "result":
      return (
        <ResultPage
          key={`${shown.id}:${shown.path}`}
          project={name}
          id={shown.id}
          path={shown.path}
          {...(shown.step === undefined ? {} : { step: shown.step })}
        />
      );
    case "trace":
      return <TracePage key={`${shown.id}:${shown.path}`} route={route} id={shown.id} path={shown.path} />;
    case "opening":
    case "no_session":
    case "nowhere": {
      const words = NOTICES[shown.screen];
      const crumbs =
        shown.screen === "opening"
          ? [{ label: name }, { label: t("console.titles.entry"), href: hrefTo("/agent") }, { label: shown.id }]
          : [{ label: name }, { label: titleOf(shown.screen) }];
      return (
        <Page crumbs={crumbs} title={titleOf(shown.screen)}>
          <div className="console-notice">
            <EmptyState
              state={shown.screen === "opening" ? "busy" : "empty"}
              title={t(`console.${words}.title`)}
              actions={
                <a className={shown.screen === "no_session" ? "btn primary" : "btn"} href={hrefTo("/agent")}>
                  {t("console.back")}
                </a>
              }
            >
              {t(`console.${words}.body`)}
            </EmptyState>
          </div>
        </Page>
      );
    }
  }
}

/**
 * The console at a route: its screen, in the shell.
 *
 * @param props - The route, and what the API told.
 * @returns The console.
 */
export function Console(props: ConsoleProps): ReactNode {
  const { route, project, unreachable = false, menu, counts, sessions } = props;
  return (
    <Shell
      route={route}
      unreachable={unreachable}
      busy={busyOf(sessions)}
      bare={isTrace(route)}
      {...(project === undefined ? {} : { project })}
      {...(menu === undefined ? {} : { menu })}
      {...(counts === undefined ? {} : { counts })}
    >
      <Screen {...props} />
    </Shell>
  );
}
