import { Button, ListRow, MetaLine, OutcomeIcon } from "@open-qa-stack/ui";
import type { ChangeEventHandler, FormEventHandler, ReactNode } from "react";
import type { LastVerdict, LaunchRequest, RepositoryTest } from "@open-qa-stack/domain/sessions";
import { dayText, hourText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { LEVELS, levelName, statusCount, statusName } from "../i18n/vocabulary.ts";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { applicationName } from "../applications/application-names.ts";
import { hrefTo, parseRoute, withPanel, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { TestRelaunch, type RelaunchState } from "./test-relaunch.tsx";
import { TestPreview, TestsNav, type TreeChoice, type TreeView } from "./tests-panes.tsx";
import { TESTS_PATH } from "./tests-paths.ts";
import type { TestsState } from "./tests-state.ts";

/** What the person does on the screen of the tests. */
export interface TestsControls {
  /** Narrows the tests to the words of the search form. */
  readonly search: FormEventHandler<HTMLFormElement>;
  /** Groups the tests by what the list chosen says: their application, their domain, their functionality or their level. */
  readonly group: ChangeEventHandler<HTMLSelectElement>;
}

/** A relaunch the screen offers: where it stands, and what asks for it. */
export interface RelaunchOffer {
  readonly state: RelaunchState;
  /** Runs the tests again, against the environment chosen, if any. */
  readonly onLaunch: (where: Pick<LaunchRequest, "environment">) => void;
}

/** What the screen of the tests is drawn from. */
export interface TestsScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** Where the console is: the tests, with the level and the words they are narrowed to. */
  readonly route: Route;
  readonly state: TestsState;
  readonly controls: TestsControls;
  /** What came of each test the last time it ran. */
  readonly verdicts?: readonly LastVerdict[];
  /** Where the relaunch of the tests that failed stands; none offers it. */
  readonly relaunch?: RelaunchState;
  /** Runs the files of the tests that failed again, against the environment chosen, if any. */
  readonly onRelaunch?: (where: Pick<LaunchRequest, "environment">) => void;
  /** Where the run of every test again stands; none offers it. */
  readonly relaunchAll?: RelaunchState;
  /** Runs every test of the repository again, against the environment chosen, if any. */
  readonly onRelaunchAll?: (where: Pick<LaunchRequest, "environment">) => void;
  /** The run of the files of the tests listed, once an application is chosen; none offers it. */
  readonly folder?: RelaunchOffer;
  /** The run of the file of the test previewed; none offers it. */
  readonly previewed?: RelaunchOffer;
}

/** What the list keeps of the tests by what came of them last: those that failed, those that passed, or those never run. */
export type Outcome = "failed" | "passed" | "never";

/** The outcomes the list is narrowed to, in the order the filters offer them. */
const OUTCOMES = ["failed", "passed", "never"] as const satisfies readonly Outcome[];

/** How the address narrows the list: to a level, to what came of the tests, to what they test, to the words of a search; how it groups them, and the group it shows whole. */
export interface TestsFilter {
  /** The application the tests act on, which the tree of the screen chooses. */
  readonly app?: string | undefined;
  /** The domain of the tests, under the application chosen. */
  readonly domain?: string | undefined;
  /** The path of the test whose preview shows beside the list. */
  readonly test?: string | undefined;
  readonly level?: string | undefined;
  readonly outcome?: string | undefined;
  /** `api` for the tests of an API, `web` for those of the screens. */
  readonly type?: string | undefined;
  readonly search?: string | undefined;
  /** `application`, `domain`, `feature` or `level`; by what the tree chose under when left out. */
  readonly group?: string | undefined;
  /** The group whose every test is shown, past the first {@link GROUP_ROWS}. */
  readonly whole?: string | undefined;
  /** `level` for the tree ranged by level; by application when left out. */
  readonly by?: string | undefined;
}

/** How the list groups the tests: by the application they act on first, by their domain, by their functionality, or by their level. */
export const GROUPINGS = ["application", "domain", "feature", "level"] as const;

/** How the list groups the tests. */
export type Grouping = (typeof GROUPINGS)[number];

/** How many tests a group shows before the link that shows the others. */
export const GROUP_ROWS = 10;

/** What a test tests: an API, which it calls without a browser, or the screens of an application. */
export type TestType = "web" | "api";

/** What a test tests, by its kind. */
function typeOf(test: RepositoryTest): TestType {
  return test.kind === "api" ? "api" : "web";
}

/**
 * What came of a test the last time it ran, among the verdicts of the instance.
 *
 * @param test - The test.
 * @param verdicts - What came of each test the last time it ran.
 * @returns Its verdict; none for a test that never ran.
 */
export function verdictOf(test: RepositoryTest, verdicts: readonly LastVerdict[]): LastVerdict["verdict"] | undefined {
  return lastOf(test, verdicts)?.verdict;
}

/** What came of a test the last time it ran — when, where, and why it failed —; none for a test that never ran. */
function lastOf(test: RepositoryTest, verdicts: readonly LastVerdict[]): LastVerdict | undefined {
  return verdicts.find((verdict) => verdict.path === test.path && verdict.title === test.title);
}

/** Whether a verdict is one the list keeps for an outcome: a failure, a pass, flaky or not, or none. */
function isOutcome(verdict: LastVerdict["verdict"] | undefined, outcome: Outcome): boolean {
  if (outcome === "never") return verdict === undefined;
  return outcome === "failed" ? verdict === "failed" : verdict === "passed" || verdict === "flaky";
}

/** Whether a test holds every word of a search, in its title, its path or its tags, case aside. */
function matches(test: RepositoryTest, search: string): boolean {
  const text = [test.title, test.path, ...test.tags].join(" ").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "")
    .every((word) => text.includes(word));
}

/**
 * The link to the screen narrowed to an application and a domain, to a level, to what came of the tests, to what they
 * test and to the words of a search, with the test whose preview shows beside the list.
 *
 * @param filter - The application, the domain, the test, the level, the outcome, the type and the words; every test for what is left out, and for empty words.
 * @returns The fragment to put in an `href`.
 */
export function testsHref({ app, domain, test, level, outcome, type, search, group, whole, by }: TestsFilter = {}): string {
  return hrefTo(TESTS_PATH, {
    ...(by === undefined ? {} : { by }),
    ...(app === undefined ? {} : { app }),
    ...(domain === undefined ? {} : { domain }),
    ...(test === undefined ? {} : { test }),
    ...(level === undefined ? {} : { level }),
    ...(outcome === undefined ? {} : { outcome }),
    ...(type === undefined ? {} : { type }),
    ...(search === undefined || search === "" ? {} : { q: search }),
    ...(group === undefined ? {} : { group }),
    ...(whole === undefined ? {} : { whole }),
  });
}

/** The filter the address keeps, the group shown whole aside: what a link to another filter keeps of it. */
function filterOf(route: Route): TestsFilter {
  const { app, domain, level, outcome, type, q: search, group, by } = route.query;
  return { app, domain, level, outcome, type, search, group, by };
}

/** The outcome the address narrows the list to, if it is one the list knows. */
function outcomeOf(route: Route): Outcome | undefined {
  return OUTCOMES.find((outcome) => outcome === route.query["outcome"]);
}

/**
 * The tests the address keeps: those of the application, the domain, the level, the outcome and the type chosen,
 * that hold the words searched.
 *
 * @param tests - Every test of the repository.
 * @param route - Where the console is.
 * @param verdicts - What came of each test the last time it ran.
 * @returns The tests kept, in the order of the repository.
 */
export function shownTests(tests: readonly RepositoryTest[], route: Route, verdicts: readonly LastVerdict[]): readonly RepositoryTest[] {
  const { app, domain, level, type, q: search = "" } = route.query;
  const outcome = outcomeOf(route);
  return tests.filter(
    (test) =>
      (app === undefined || test.applications[0] === app) &&
      (domain === undefined || test.domain === domain) &&
      (level === undefined || test.level === level) &&
      (outcome === undefined || isOutcome(verdictOf(test, verdicts), outcome)) &&
      (type === undefined || typeOf(test) === type) &&
      matches(test, search),
  );
}

/** A choice of the panel of the filters: its words, how many tests it keeps, and where it leads. */
interface Choice {
  readonly label: string;
  readonly count: number;
  readonly href: string;
  readonly current: boolean;
}

/** The choices of the panel under a heading: a row each, the one chosen marked by a filled round. */
function Choices({ heading, label, choices }: { readonly heading: string; readonly label: string; readonly choices: readonly Choice[] }): ReactNode {
  return (
    <>
      <h3 className="grp">{heading}</h3>
      <nav className="tests-level-rows" aria-label={label}>
        {choices.map((choice) => (
          <a
            key={choice.label}
            className={choice.current ? "row tests-level-row on" : "row tests-level-row"}
            href={choice.href}
            aria-current={choice.current ? "page" : undefined}
          >
            <span className="tests-radio" aria-hidden="true" />
            <span className="grow">{choice.label}</span>
            <span className="small muted">{choice.count}</span>
          </a>
        ))}
      </nav>
    </>
  );
}

/**
 * The panel the list is narrowed and grouped in: the words of a search, what came of the tests last, their level,
 * what they test when the repository holds both kinds, and how the list groups them.
 */
function FilterPanel({
  tests,
  verdicts,
  route,
  controls,
  grouping,
}: {
  readonly tests: readonly RepositoryTest[];
  readonly verdicts: readonly LastVerdict[];
  readonly route: Route;
  readonly controls: TestsControls;
  readonly grouping: Grouping;
}): ReactNode {
  const kept = filterOf(route);
  const types = (["web", "api"] as const).map((type) => ({ type, count: tests.filter((test) => typeOf(test) === type).length }));
  return (
    <SidePanel id="tests-levels" title={t("tests.filterTitle")} close={withPanel(route)}>
      <form className="tests-search" role="search" onSubmit={controls.search}>
        <input type="search" name="q" defaultValue={kept.search} aria-label={t("tests.search")} placeholder={t("tests.search")} />
      </form>
      <Choices
        heading={t("tests.outcomeFilter")}
        label={t("tests.outcomeFilter")}
        choices={[undefined, ...OUTCOMES].map((outcome) => ({
          label: outcome === undefined ? t("tests.allOutcomes") : t(`tests.outcomes.${outcome}`),
          count: outcome === undefined ? tests.length : tests.filter((test) => isOutcome(verdictOf(test, verdicts), outcome)).length,
          href: withPanel(parseRoute(testsHref({ ...kept, outcome })), "levels"),
          current: kept.outcome === outcome,
        }))}
      />
      <Choices
        heading={t("tests.levelHeading")}
        label={t("tests.levelFilter")}
        choices={[undefined, ...LEVELS].map((level) => ({
          label: level === undefined ? t("tests.allLevels") : levelName(level),
          count: level === undefined ? tests.length : tests.filter((test) => test.level === level).length,
          href: withPanel(parseRoute(testsHref({ ...kept, level })), "levels"),
          current: kept.level === level,
        }))}
      />
      {types.every(({ count }) => count > 0) && (
        <Choices
          heading={t("tests.typeHeading")}
          label={t("tests.typeFilter")}
          choices={[{ type: undefined, count: tests.length }, ...types].map(({ type, count }) => ({
            label: type === undefined ? t("tests.allTypes") : t(`tests.types.${type}`),
            count,
            href: withPanel(parseRoute(testsHref({ ...kept, type })), "levels"),
            current: kept.type === type,
          }))}
        />
      )}
      <label className="tests-grouping">
        <h3 className="grp">{t("tests.groupBy")}</h3>
        <select name="group" value={grouping} onChange={controls.group}>
          {GROUPINGS.map((choice) => (
            <option key={choice} value={choice}>
              {t(`tests.groupings.${choice}`)}
            </option>
          ))}
        </select>
      </label>
    </SidePanel>
  );
}

/** What a row says under the title of a test: why it failed, or what came of it last and when; then its level and what it tests. */
function RowFacts({ test, last }: { readonly test: RepositoryTest; readonly last: LastVerdict | undefined }): ReactNode {
  const facts = [
    test.level === undefined ? undefined : levelName(test.level),
    test.kind === "visual" ? t("tests.visual") : t(`tests.types.${typeOf(test)}`),
  ].filter((fact) => fact !== undefined);
  const lead =
    last === undefined ? (
      t("test.neverRun")
    ) : last.verdict === "failed" ? (
      <span className="tests-ko">
        {last.failure?.message ?? (last.failure?.step === undefined ? statusName("failed") : t("tests.failedAt", { step: last.failure.step.number }))}
      </span>
    ) : (
      t("tests.verdictOn", { verdict: statusName(last.verdict), day: dayText(last.ranAt), hour: hourText(last.ranAt) })
    );
  return (
    <>
      {lead}
      {facts.map((fact) => ` · ${fact}`).join("")}
    </>
  );
}

/** A group of the list: what it is, how it is named, and its tests. */
interface TestGroup {
  readonly key: string;
  readonly label: string;
  readonly tests: readonly RepositoryTest[];
}

/**
 * The tests grouped as the list asks: by the application they act on first — a test that crosses applications is under
 * its first —, by their domain, by their functionality, or by their level, in the order of the pyramid; each group in
 * the order of the first test of it, a test with nothing to group it by last.
 */
function groupsOf(tests: readonly RepositoryTest[], grouping: Grouping): readonly TestGroup[] {
  const keyOf = (test: RepositoryTest): string => (grouping === "application" ? test.applications[0] : test[grouping]) ?? "";
  const labelOf = (key: string): string => {
    if (key === "") return t(`tests.without.${grouping}`);
    return grouping === "application" ? applicationName(key) : grouping === "level" ? levelName(key) : key;
  };
  const keys = [...new Set(tests.map(keyOf))];
  const ordered = grouping === "level" ? keys.toSorted((left, right) => rankOf(left) - rankOf(right)) : keys;
  const named = ordered.filter((key) => key !== "");
  return [...named, ...(ordered.includes("") ? [""] : [])].map((key) => ({ key, label: labelOf(key), tests: tests.filter((test) => keyOf(test) === key) }));
}

/** The rank of a level in the pyramid. */
function rankOf(level: string): number {
  return LEVELS.indexOf(level as (typeof LEVELS)[number]);
}

/** A group of the list: its name and how many tests it holds, then its first {@link GROUP_ROWS} tests, then the link that shows the others. */
function Group({ group, verdicts, route }: { readonly group: TestGroup; readonly verdicts: readonly LastVerdict[]; readonly route: Route }): ReactNode {
  const whole = route.query["whole"] === group.key;
  const shown = whole ? group.tests : group.tests.slice(0, GROUP_ROWS);
  return (
    <section className="tests-group" aria-label={group.label}>
      <h3 className="tests-group-head">
        <span>{group.label}</span>
        <span className="tests-group-count">{group.tests.length}</span>
      </h3>
      {shown.map((test) => {
        const last = lastOf(test, verdicts);
        return (
          <ListRow
            key={`${test.path}\n${test.title}`}
            inset
            chevron={false}
            current={route.query["test"] === test.path}
            leading={
              <OutcomeIcon outcome={last === undefined ? "not-run" : last.verdict} label={last === undefined ? t("test.neverRun") : statusName(last.verdict)} />
            }
            title={test.title}
            description={<RowFacts test={test} last={last} />}
            href={testsHref({ ...filterOf(route), test: test.path })}
          />
        );
      })}
      {shown.length < group.tests.length && (
        <a className="tests-more" href={testsHref({ ...filterOf(route), whole: group.key })}>
          {t("tests.more", { count: group.tests.length - shown.length })}
        </a>
      )}
    </section>
  );
}

/** What the screen says under its title: how many tests and applications, how many failed, how many never ran. */
function Lead({ tests, verdicts }: { readonly tests: readonly RepositoryTest[]; readonly verdicts: readonly LastVerdict[] }): ReactNode {
  const applications = new Set(tests.flatMap((test) => test.applications.slice(0, 1))).size;
  const failed = tests.filter((test) => verdictOf(test, verdicts) === "failed").length;
  const never = tests.filter((test) => verdictOf(test, verdicts) === undefined).length;
  return (
    <MetaLine
      items={[
        t("tests.count", { count: tests.length }),
        ...(applications === 0 ? [] : [t("tests.applications", { count: applications })]),
        ...(failed === 0
          ? []
          : [
              <span key="failed" className="tests-ko">
                {statusCount("failed", failed)}
              </span>,
            ]),
        ...(never === 0 ? [] : [t("tests.never", { count: never })]),
      ]}
    />
  );
}

/** What the list holds, under its heading: how many tests, how many failed, and how many never ran. */
function folderFacts(tests: readonly RepositoryTest[], verdicts: readonly LastVerdict[]): string {
  const failed = tests.filter((test) => verdictOf(test, verdicts) === "failed").length;
  const never = tests.filter((test) => verdictOf(test, verdicts) === undefined).length;
  return [
    t("tests.count", { count: tests.length }),
    ...(failed === 0 ? [] : [statusCount("failed", failed)]),
    never === 0 ? t("tests.allRun") : t("tests.never", { count: never }),
  ].join(" · ");
}

/** The heading of the list: what the tree chose, the application of a domain over it. */
function folderTitle(route: Route): { readonly title: string; readonly over?: string } {
  const { app, domain, level } = route.query;
  const outcome = outcomeOf(route);
  if (app !== undefined && domain !== undefined) return { title: domain, over: app };
  if (app !== undefined) return { title: applicationName(app) };
  if (level !== undefined) return { title: levelName(level) };
  if (outcome !== undefined) return { title: t(`tests.outcomes.${outcome}`) };
  return { title: t("tests.pane.allTests") };
}

/**
 * The screen of the tests of the repository: at its left the tree of the applications and their domains, or of the
 * levels, and the views; in its middle the tests the tree chose, grouped by the level under it, each with what came
 * of it last, narrowed in a panel to what came of them, to a level, to what they test and to the words of a search
 * that the address keeps, so that a person shares what they look at; at its right the preview of the test chosen in
 * the list. Its actions run every test again, the files of the tests that failed, and those of the folder chosen. A
 * phone shows the tree alone until something is chosen in it.
 *
 * @param props - The name of the project, where the console is, what the instance told, and the relaunches.
 * @returns The screen.
 */
export function TestsScreen({
  project,
  route,
  state,
  controls,
  verdicts = [],
  relaunch,
  onRelaunch,
  relaunchAll,
  onRelaunchAll,
  folder,
  previewed,
}: TestsScreenProps): ReactNode {
  const title = t("tests.title");
  const { tests } = state;
  const kept = filterOf(route);
  const { app, domain, level, group } = route.query;
  const view: TreeView = kept.by === "level" ? "level" : "application";
  const grouping = GROUPINGS.find((candidate) => candidate === group) ?? (domain !== undefined ? "feature" : app !== undefined ? "domain" : "application");
  const shown = shownTests(tests ?? [], route, verdicts);
  const failing = (tests ?? []).filter((test) => verdictOf(test, verdicts) === "failed").length;
  const chosen = (tests ?? []).find((test) => test.path === route.query["test"]);
  const listed = tests !== undefined && tests.length > 0;
  const rooted = Object.keys(route.query).every((key) => key === "by" || key === "group" || key === "panel");
  const failures =
    failing === 0 || relaunch === undefined || onRelaunch === undefined
      ? undefined
      : (where: string) => (
          <div className={`tests-relaunch-failures ${where}`}>
            <TestRelaunch
              state={relaunch}
              onLaunch={onRelaunch}
              several={{ label: t("tests.relaunchFailures", { count: failing }), note: t("tests.relaunchFailuresNote") }}
            />
          </div>
        );
  const all =
    !listed || relaunchAll === undefined || onRelaunchAll === undefined ? undefined : (
      <TestRelaunch
        state={relaunchAll}
        onLaunch={onRelaunchAll}
        several={{ label: t("tests.relaunchAll"), note: t("tests.relaunchAllNote"), icon: "play", secondary: true }}
      />
    );
  const heading = folderTitle(route);
  const choose = (choice: TreeChoice): string => testsHref({ ...choice, ...(view === "level" ? { by: "level" } : {}) });
  return (
    <Page
      crumbs={[{ label: project }, { label: title }]}
      title={title}
      {...(listed ? { hint: <Lead tests={tests} verdicts={verdicts} /> } : {})}
      {...(all === undefined && failures === undefined
        ? {}
        : {
            actions: (
              <>
                {all}
                {failures?.("tests-wide")}
              </>
            ),
          })}
    >
      {tests === undefined ? (
        <EmptyState title={t("tests.reading")}>
          <span role="status">{state.unread ?? t("tests.readingNote")}</span>
        </EmptyState>
      ) : tests.length === 0 ? (
        <EmptyState title={t("tests.none")}>{t("tests.noneNote")}</EmptyState>
      ) : (
        <div className={["tests-layout", chosen === undefined ? "" : "previewing", rooted ? "rooted" : ""].filter((part) => part !== "").join(" ")}>
          <TestsNav
            tests={tests}
            verdict={(test) => lastOf(test, verdicts)}
            view={view}
            chosen={{ app, domain, level, outcome: kept.outcome }}
            hrefOf={choose}
            viewHref={(choice) => testsHref(choice === "level" ? { by: "level" } : {})}
          />
          {failures?.("tests-narrow")}
          <section className="tests-main" aria-label={heading.title}>
            <div className="tests-head">
              <div className="tests-head-text">
                {heading.over !== undefined && <ApplicationSwatch id={heading.over} />}
                <h2>{heading.title}</h2>
              </div>
              <Button href={withPanel(route, "levels")} icon="filter">
                {t("tests.pane.filter")}
              </Button>
              {folder !== undefined && app !== undefined && (
                <TestRelaunch
                  state={folder.state}
                  onLaunch={folder.onLaunch}
                  several={{ label: t("tests.pane.runFolder"), note: t("tests.pane.runFolderNote"), icon: "play", secondary: true }}
                />
              )}
            </div>
            <p className="tests-head-facts">{folderFacts(shown, verdicts)}</p>
            {shown.length === 0 ? (
              <EmptyState title={t("tests.noMatch")}>{t("tests.noMatchNote")}</EmptyState>
            ) : (
              groupsOf(shown, grouping).map((grouped) => <Group key={grouped.key} group={grouped} verdicts={verdicts} route={route} />)
            )}
          </section>
          {chosen !== undefined && (
            <TestPreview
              test={chosen}
              last={lastOf(chosen, verdicts)}
              closeHref={testsHref(filterOf(route))}
              {...(previewed === undefined
                ? {}
                : {
                    relaunch: (
                      <TestRelaunch
                        state={previewed.state}
                        onLaunch={previewed.onLaunch}
                        several={{ label: t("tests.pane.replay"), note: t("tests.pane.replayNote") }}
                      />
                    ),
                  })}
            />
          )}
        </div>
      )}
      {tests !== undefined && route.query["panel"] === "levels" && (
        <FilterPanel tests={tests} verdicts={verdicts} route={route} controls={controls} grouping={grouping} />
      )}
    </Page>
  );
}
