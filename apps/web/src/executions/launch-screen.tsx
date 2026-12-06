import { Button, Card, Filters, Notice, Progress, RadioCard } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { CampaignOverview, LastVerdict, LaunchState, RepositoryTest, TestLaunch } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { ApplicationMark } from "../applications/application-mark.tsx";
import { applicationName } from "../applications/application-names.ts";
import { campaignHref } from "../campaigns/campaigns-paths.ts";
import { hourText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { testHref } from "../tests/tests-paths.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { launchText } from "./execution-text.ts";
import { EXECUTIONS_PATH, executionHref, RUNNING_PATH } from "./executions-paths.ts";
import { applicationsOf, launchedPaths, launchedTests, LAUNCH_SCOPES, testsOfScope, type LaunchEnvironment, type LaunchScope } from "./launch-selection.ts";
import { failuresFirst, VerdictBadge, VerdictCounts } from "./verdicts.tsx";

/** Where the launch a person asked stands: sent to the instance, or refused with why. */
export interface LaunchAsked {
  readonly pending: boolean;
  readonly refusal?: string;
}

/** What the form that launches tests is drawn from, and what changes it. */
export interface LauncherProps {
  /** The tests of the repository. */
  readonly tests: PolledState<readonly RepositoryTest[]>;
  /** What came of each test the instance ever ran, last. */
  readonly verdicts: readonly LastVerdict[];
  /** The environments the configuration declares. */
  readonly environments: readonly LaunchEnvironment[];
  /** The tests the launch is made of, as the address says. */
  readonly scope: LaunchScope;
  /** The environment chosen; the first one declared until the person chooses. */
  readonly environment: string | undefined;
  /** The applications whose tests the person left out. */
  readonly unticked: ReadonlySet<string>;
  readonly asked: LaunchAsked;
  readonly onEnvironment: (name: string) => void;
  /** Ticks or unticks the tests of an application. */
  readonly onApplication: (id: string, ticked: boolean) => void;
  /** Launches the files of the tests chosen against the environment chosen. */
  readonly onLaunch: (paths: readonly string[], environment: string) => void;
}

/** What the screen that launches tests is drawn from. */
export interface LaunchScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** What the instance told of the launches. */
  readonly state: PolledState<LaunchState>;
  /** The campaigns of the project, which name the one a launch runs for. */
  readonly campaigns: readonly CampaignOverview[];
  /** The form that launches tests; none draws the launch that runs alone. */
  readonly launcher?: LauncherProps;
}

/** The address of the screen that launches the tests of a scope. */
export function launchHref(scope: LaunchScope): string {
  return hrefTo(RUNNING_PATH, scope === "all" ? {} : { scope });
}

/** Which tests: the views of the tests of the repository, then their applications, each ticked to keep its tests. */
function WhichTests({
  launcher,
  listed,
  scoped,
}: {
  readonly launcher: LauncherProps;
  readonly listed: readonly RepositoryTest[];
  readonly scoped: readonly RepositoryTest[];
}): ReactNode {
  return (
    <Card padding="lg" title={t("launcher.which")} description={t("launcher.whichNote")}>
      <Filters
        label={t("launcher.which")}
        items={LAUNCH_SCOPES.map((scope) => ({
          label: t(`launcher.scopes.${scope}`),
          count: testsOfScope(listed, launcher.verdicts, scope).length,
          href: launchHref(scope),
          current: scope === launcher.scope,
        }))}
      />
      {scoped.length === 0 ? (
        <p className="launch-none">{t("launcher.noTest")}</p>
      ) : (
        <ul className="launch-applications">
          {applicationsOf(scoped).map(({ id, count }) => (
            <li key={id}>
              <label className="launch-application">
                <input type="checkbox" checked={!launcher.unticked.has(id)} onChange={(event) => launcher.onApplication(id, event.currentTarget.checked)} />
                <ApplicationMark id={id} size="sm" />
                <span className="launch-application-name">{applicationName(id)}</span>
                <span className="launch-application-count">{t("tests.count", { count })}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Where: the environments the configuration declares, each with the applications that run on it, one chosen. */
function Where({ launcher, chosen }: { readonly launcher: LauncherProps; readonly chosen: string | undefined }): ReactNode {
  if (launcher.environments.length === 0) return null;
  return (
    <Card padding="lg" title={t("launcher.where")} description={t("launcher.whereNote")}>
      <fieldset
        className="launch-environments"
        aria-label={t("launcher.where")}
        onChange={(event) => launcher.onEnvironment((event.target as unknown as HTMLInputElement).value)}
      >
        {launcher.environments.map(({ name, applications }) => (
          <RadioCard
            key={name}
            name="environment"
            value={name}
            label={name}
            description={
              applications.length === 1
                ? t("launcher.only", { name: applicationName(applications[0]!) })
                : t("launcher.applications", { count: applications.length })
            }
            defaultChecked={name === chosen}
          />
        ))}
      </fieldset>
    </Card>
  );
}

/** The summary of the launch: how many tests on which environment, that they run as they are, and what launches them. */
function Summary({
  launcher,
  launched,
  chosen,
  running,
}: {
  readonly launcher: LauncherProps;
  readonly launched: readonly RepositoryTest[];
  readonly chosen: string | undefined;
  readonly running: boolean;
}): ReactNode {
  const count = launched.length;
  return (
    <Card padding="lg">
      <section className="launch-summary" aria-label={t("launcher.summary")}>
        <span className="launch-summary-label">{t("launcher.summary")}</span>
        <h2 className="launch-summary-title">
          {chosen === undefined ? t("launcher.tests", { count }) : t("launcher.testsOn", { count, environment: chosen })}
        </h2>
        <p className="launch-summary-note">{t("launcher.asTheyAre")}</p>
        <Button
          variant="primary"
          icon="play"
          block
          disabled={count === 0 || chosen === undefined || running || launcher.asked.pending}
          onClick={() => launcher.onLaunch(launchedPaths(launched), chosen!)}
        >
          {launcher.asked.pending ? t("launcher.pending") : count === 0 ? t("launcher.launchNone") : t("launcher.launch", { count })}
        </Button>
        {launcher.asked.refusal !== undefined && <Notice tone="ko">{launcher.asked.refusal}</Notice>}
      </section>
    </Card>
  );
}

/** A launch that runs: since when, how far it went, what came of the tests it finished, where it comes from; then those tests, the failures first. */
function Running({ launch, campaigns }: { readonly launch: TestLaunch; readonly campaigns: readonly CampaignOverview[] }): ReactNode {
  const finished = failuresFirst(launch.progress?.finished ?? []);
  const total = launch.progress?.total;
  return (
    <>
      <Card padding="lg">
        <section className="launch-running" role="status" aria-label={t("running.title")}>
          <b>{t("running.title")}</b>
          <span className="launch-running-note">
            {t("running.since", { time: hourText(launch.startedAt) })} ·{" "}
            {total === undefined ? t("running.preparing") : t("running.progress", { finished: finished.length, total })}
          </span>
          <Progress {...(total === undefined || total === 0 ? {} : { value: finished.length / total })} label={t("running.title")} />
          <span className="launch-running-counts">
            <VerdictCounts results={finished} />
          </span>
          <span className="launch-running-note">
            {launch.campaign === undefined ? launchText(launch, campaigns) : <a href={campaignHref(launch.campaign)}>{launchText(launch, campaigns)}</a>}
          </span>
        </section>
      </Card>
      {finished.length > 0 && (
        <Card padding="none" title={t("running.finished")} description={t("tests.count", { count: finished.length })}>
          <ul className="launch-finished">
            {finished.map(({ path, title, verdict }, rank) => (
              <li key={rank}>
                <a href={testHref(path)}>
                  <VerdictBadge verdict={verdict} />
                  <span>{title}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** The launch that runs, or that none does: what the last one kept, or why it kept nothing. */
function Launches({ state, campaigns }: Pick<LaunchScreenProps, "state" | "campaigns">): ReactNode {
  if (state.value === undefined)
    return (
      <EmptyState title={t("execution.reading")}>
        <span role="status">{state.unread ?? t("execution.readingNote")}</span>
      </EmptyState>
    );
  const { running, last } = state.value;
  if (running !== undefined) return <Running launch={running} campaigns={campaigns} />;
  return (
    <Card padding="lg">
      <p className="launch-ended">
        <b>{t("running.none")}</b>
        <span className="launch-running-note">
          {last?.execution === undefined ? (last?.failure ?? t("running.noneNote")) : <a href={executionHref(last.execution)}>{t("running.last")} →</a>}
        </span>
      </p>
    </Card>
  );
}

/**
 * The screen that launches tests, as they are in the repository: which tests — every one, those that failed last or
 * those never run, narrowed by their applications — and where, a summary of the launch with what starts it, and the
 * launch that runs, followed until it ends.
 *
 * @param props - The name of the project, what the instance told of the launches, the campaigns, and the form.
 * @returns The screen.
 */
export function LaunchScreen({ project, state, campaigns, launcher }: LaunchScreenProps): ReactNode {
  const title = t("launcher.title");
  const scoped = launcher === undefined ? [] : testsOfScope(launcher.tests.value ?? [], launcher.verdicts, launcher.scope);
  const launched = launcher === undefined ? [] : launchedTests(scoped, launcher.unticked);
  const chosen = launcher?.environment ?? launcher?.environments[0]?.name;
  return (
    <Page
      crumbs={[{ label: project }, { label: t("executions.title"), href: hrefTo(EXECUTIONS_PATH) }, { label: title }]}
      title={title}
      hint={t("launcher.lead")}
    >
      <div className="launch-layout">
        {launcher !== undefined && (
          <div className="launch-main">
            {launcher.tests.value === undefined ? (
              <EmptyState title={t("launcher.reading")}>
                <span role="status">{launcher.tests.unread ?? t("launcher.readingNote")}</span>
              </EmptyState>
            ) : (
              <>
                <WhichTests launcher={launcher} listed={launcher.tests.value} scoped={scoped} />
                <Where launcher={launcher} chosen={chosen} />
              </>
            )}
          </div>
        )}
        <div className="launch-side">
          {launcher?.tests.value !== undefined && (
            <Summary launcher={launcher} launched={launched} chosen={chosen} running={state.value?.running !== undefined} />
          )}
          <Launches state={state} campaigns={campaigns} />
        </div>
      </div>
    </Page>
  );
}
