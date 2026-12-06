import { Status } from "@open-qa-stack/ui";
import type { ChangeEventHandler, FormEventHandler, ReactNode } from "react";
import type { LastVerdict, LaunchRequest, RepositoryTest } from "@open-qa-stack/domain/sessions";
import { dayText, hourText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { LEVELS, levelName, statusCount, statusName } from "../i18n/vocabulary.ts";
import { applicationName } from "../applications/application-names.ts";
import { hrefTo, withPanel, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { TestRelaunch, type RelaunchState } from "./test-relaunch.tsx";
import { TestPreview, TestsNav } from "./tests-panes.tsx";
import { TESTS_PATH } from "./tests-paths.ts";
import type { TestsState } from "./tests-state.ts";

/** What the person does on the screen of the tests. */
export interface TestsControls {
  /** Narrows the tests to the words of the search form. */
  readonly search: FormEventHandler<HTMLFormElement>;
  /** Groups the tests by what the list chosen says: their application, their domain or their level. */
  readonly group: ChangeEventHandler<HTMLSelectElement>;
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
}

/** What the list keeps of the tests by what came of them last: those that failed, or those that passed. */
export type Outcome = "failed" | "passed";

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
  /** `domain` or `level`; by application when left out. */
  readonly group?: string | undefined;
  /** The group whose every test is shown, past the first {@link GROUP_ROWS}. */
  readonly whole?: string | undefined;
}

/** How the list groups the tests: by the application they act on first, by their domain, or by their level. */
export const GROUPINGS = ["application", "domain", "level"] as const;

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

/** Whether a verdict is one the list keeps for an outcome: a failure, or a pass, flaky or not. */
function isOutcome(verdict: LastVerdict["verdict"] | undefined, outcome: Outcome): boolean {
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
export function testsHref({ app, domain, test, level, outcome, type, search, group, whole }: TestsFilter = {}): string {
  return hrefTo(TESTS_PATH, {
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
  const { app, domain, level, outcome, type, q: search, group } = route.query;
  return { app, domain, level, outcome, type, search, group };
}

/** The filter of the outcomes: every test, those that failed last, those that passed, each with how many tests it holds. */
function OutcomeFilter({
  tests,
  verdicts,
  route,
}: {
  readonly tests: readonly RepositoryTest[];
  readonly verdicts: readonly LastVerdict[];
  readonly route: Route;
}): ReactNode {
  const kept = filterOf(route);
  const chosen = kept.outcome;
  const entries = [
    { outcome: undefined, label: t("tests.allOutcomes"), count: tests.length },
    ...(["failed", "passed"] as const).map((outcome) => ({
      outcome,
      label: t(`tests.outcomes.${outcome}`),
      count: tests.filter((test) => isOutcome(verdictOf(test, verdicts), outcome)).length,
    })),
  ];
  return (
    <nav className="tests-levels" aria-label={t("tests.outcomeFilter")}>
      {entries.map(({ outcome, label, count }) => (
        <a
          key={label}
          className={outcome === chosen ? "chip on" : outcome === "failed" ? "chip ko" : "chip"}
          href={testsHref({ ...kept, outcome })}
          aria-current={outcome === chosen ? "page" : undefined}
        >
          {outcome === "failed" && outcome !== chosen && <Icon name="close" size={12} />}
          {label} <span className="muted">{count}</span>
        </a>
      ))}
    </nav>
  );
}

/** The levels of the pyramid, every level first, each with how many tests it holds. */
function levelsOf(tests: readonly RepositoryTest[]): readonly { readonly level: string | undefined; readonly label: string; readonly count: number }[] {
  return [
    { level: undefined, label: t("tests.allLevels"), count: tests.length },
    ...LEVELS.map((level) => ({ level, label: levelName(level), count: tests.filter((test) => test.level === level).length })),
  ];
}

/** The filter of the levels: every level, then each level of the pyramid with how many tests it holds; a phone opens it in a panel. */
function LevelFilter({ tests, route }: { readonly tests: readonly RepositoryTest[]; readonly route: Route }): ReactNode {
  const kept = filterOf(route);
  const chosen = kept.level;
  return (
    <nav className="tests-levels tests-levels-row" aria-label={t("tests.levelFilter")}>
      {levelsOf(tests).map(({ level, label, count }) => (
        <a
          key={label}
          className={level === chosen ? "chip on" : "chip"}
          href={testsHref({ ...kept, level })}
          aria-current={level === chosen ? "page" : undefined}
        >
          {label} <span className="muted">{count}</span>
        </a>
      ))}
    </nav>
  );
}

/** What the tests test, every type first, each with how many tests it holds; none when the list holds a single type. */
function typesOf(tests: readonly RepositoryTest[]): readonly { readonly type: TestType | undefined; readonly label: string; readonly count: number }[] {
  const types = (["web", "api"] as const).map((type) => ({
    type,
    label: t(`tests.types.${type}`),
    count: tests.filter((test) => typeOf(test) === type).length,
  }));
  return types.some(({ count }) => count === 0) ? [] : [{ type: undefined, label: t("tests.allTypes"), count: tests.length }, ...types];
}

/** The filter of what the tests test: every type, the tests of the screens, those of an API; none when the list holds a single type. */
function TypeFilter({ tests, route }: { readonly tests: readonly RepositoryTest[]; readonly route: Route }): ReactNode {
  const kept = filterOf(route);
  const chosen = kept.type;
  const types = typesOf(tests);
  if (types.length === 0) return null;
  return (
    <nav className="tests-levels tests-levels-row" aria-label={t("tests.typeFilter")}>
      {types.map(({ type, label, count }) => (
        <a key={label} className={type === chosen ? "chip on" : "chip"} href={testsHref({ ...kept, type })} aria-current={type === chosen ? "page" : undefined}>
          {label} <span className="muted">{count}</span>
        </a>
      ))}
    </nav>
  );
}

/** The panel a phone chooses a level and a type in: a row each, the one chosen marked, with how many tests it holds. */
function LevelPanel({ tests, route }: { readonly tests: readonly RepositoryTest[]; readonly route: Route }): ReactNode {
  const kept = filterOf(route);
  const { level: chosen, type: kind } = kept;
  const types = typesOf(tests);
  return (
    <SidePanel id="tests-levels" title={t("tests.filterTitle")} close={withPanel(route)}>
      <h3 className="grp">{t("tests.levelHeading")}</h3>
      <nav className="tests-level-rows" aria-label={t("tests.levelFilter")}>
        {levelsOf(tests).map(({ level, label, count }) => (
          <a
            key={label}
            className={level === chosen ? "row tests-level-row on" : "row tests-level-row"}
            href={testsHref({ ...kept, level })}
            aria-current={level === chosen ? "page" : undefined}
          >
            <span className="tests-radio" aria-hidden="true" />
            <span className="grow">{label}</span>
            <span className="small muted">{count}</span>
          </a>
        ))}
      </nav>
      {types.length > 0 && (
        <>
          <h3 className="grp">{t("tests.typeHeading")}</h3>
          <nav className="tests-level-rows" aria-label={t("tests.typeFilter")}>
            {types.map(({ type, label, count }) => (
              <a
                key={label}
                className={type === kind ? "row tests-level-row on" : "row tests-level-row"}
                href={testsHref({ ...kept, type })}
                aria-current={type === kind ? "page" : undefined}
              >
                <span className="tests-radio" aria-hidden="true" />
                <span className="grow">{label}</span>
                <span className="small muted">{count}</span>
              </a>
            ))}
          </nav>
        </>
      )}
    </SidePanel>
  );
}

/** What came of a test last, in words: the step it failed at, or its verdict at the hour it ran; that it never ran. */
function resultText(last: LastVerdict | undefined): string {
  if (last === undefined) return t("test.neverRun");
  if (last.verdict !== "failed") return t("tests.ranAt", { verdict: statusName(last.verdict), hour: hourText(last.ranAt) });
  return last.failure?.step === undefined ? statusName("failed") : t("tests.failedAt", { step: last.failure.step.number });
}

/** Where and why a test failed, on the line a phone gives it: the step, then what was expected and received when the report says both. */
function failureText(last: LastVerdict): string {
  const { expected, received } = last.failure ?? {};
  const compared = expected === undefined || received === undefined ? [] : [t("tests.compared", { expected, received })];
  return [resultText(last), ...compared].join(" · ");
}

/**
 * A test in the list, which opens its preview beside the list, marked while it shows: what came of it last, its title over its domain and functionality,
 * then its level, its kind, its steps and what came of it last in words; a test that failed in the tone of the failure.
 * A phone sets its facts under its title, with its domain, and where and why it failed under them.
 */
function TestRow({ test, last, route }: { readonly test: RepositoryTest; readonly last: LastVerdict | undefined; readonly route: Route }): ReactNode {
  const where = [test.domain, test.feature].filter((part) => part !== undefined).join(" › ");
  const verdict = last?.verdict;
  const failed = last !== undefined && last.verdict === "failed";
  const facts = [test.level === undefined ? undefined : levelName(test.level), t("tests.steps", { count: test.steps.length }), test.domain].filter(
    (fact) => fact !== undefined,
  );
  const kind = test.kind === "visual" ? t("tests.visual") : test.kind === "api" ? t("tests.types.api") : undefined;
  return (
    <a
      className={failed ? "row tests-row failed" : "row tests-row"}
      href={testsHref({ ...filterOf(route), test: test.path })}
      {...(route.query["test"] === test.path ? { "aria-current": "true" } : {})}
    >
      <span className={`tests-mark ${verdict ?? "never"}`} role="img" aria-label={verdict === undefined ? t("test.neverRun") : statusName(verdict)}>
        {verdict !== undefined && <Icon name={failed ? "close" : "check"} size={12} />}
      </span>
      <div className="grow tests-row-text">
        <b>{test.title}</b>
        {where !== "" && <div className="small muted mono tests-wide">{where}</div>}
        <div className="small muted tests-narrow">
          {facts.join(" · ")}
          {kind !== undefined && <> · {kind}</>}
        </div>
        {failed && <div className="small tests-verdict ko tests-narrow">{failureText(last)}</div>}
      </div>
      <span className="tests-row-facts small muted tests-wide">
        {test.level !== undefined && <span>{levelName(test.level)}</span>}
        {kind !== undefined && <Status tone="outline">{kind}</Status>}
        <span>{t("tests.steps", { count: test.steps.length })}</span>
        <span className={failed ? "tests-verdict ko" : "tests-verdict"}>{resultText(last)}</span>
      </span>
      <Icon name="chevron" />
    </a>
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
 * its first —, by their domain, or by their level, in the order of the pyramid; each group in the order of the first
 * test of it, a test with nothing to group it by last.
 */
function groupsOf(tests: readonly RepositoryTest[], grouping: Grouping): readonly TestGroup[] {
  const keyOf = (test: RepositoryTest): string => (grouping === "application" ? test.applications[0] : grouping === "domain" ? test.domain : test.level) ?? "";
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

/**
 * A group of the list, which folds under its name: open when one of its tests failed, or when it comes first. It shows
 * its first {@link GROUP_ROWS} tests, then the link that shows the others; a phone tells how many failed out of how many.
 */
function Group({
  group,
  rank,
  verdicts,
  route,
}: {
  readonly group: TestGroup;
  readonly rank: number;
  readonly verdicts: readonly LastVerdict[];
  readonly route: Route;
}): ReactNode {
  const failed = group.tests.filter((test) => verdictOf(test, verdicts) === "failed").length;
  const whole = route.query["whole"] === group.key;
  const shown = whole ? group.tests : group.tests.slice(0, GROUP_ROWS);
  const count = t("tests.count", { count: group.tests.length });
  return (
    <details className="card tests-group" open={failed > 0 || rank === 0 || whole}>
      <summary className="tests-group-head">
        <Icon name="chevron" />
        <b>{group.label}</b>
        <span className="small muted grow tests-wide">{count}</span>
        {failed > 0 && (
          <span className="tests-wide">
            <Status tone="ko">{statusCount("failed", failed)}</Status>
          </span>
        )}
        <span className="small muted tests-narrow tests-group-count">
          {failed > 0 ? t("tests.failedOf", { count: failed, total: group.tests.length }) : count}
        </span>
      </summary>
      {shown.map((test) => (
        <TestRow key={`${test.path}\n${test.title}`} test={test} last={lastOf(test, verdicts)} route={route} />
      ))}
      {shown.length < group.tests.length && (
        <a className="tests-more" href={testsHref({ ...filterOf(route), whole: group.key })}>
          {t("tests.more", { count: group.tests.length - shown.length })}
        </a>
      )}
    </details>
  );
}

/**
 * What the screen says under its title: how many tests the repository has, then when the last execution ran and
 * against what — in a sentence from a tablet, in short on a phone.
 */
function Lead({ count, verdicts }: { readonly count: number; readonly verdicts: readonly LastVerdict[] }): ReactNode {
  const latest = verdicts.reduce<LastVerdict | undefined>(
    (found, verdict) => (found === undefined || verdict.ranAt > found.ranAt ? verdict : found),
    undefined,
  );
  const when = latest === undefined ? undefined : { day: dayText(latest.ranAt), hour: hourText(latest.ranAt) };
  const environment = latest?.environment;
  return (
    <>
      <span className="tests-wide">
        {t("tests.lead", { count })}
        {when !== undefined && <> · {t(environment === undefined ? "tests.lastRun" : "tests.lastRunIn", { ...when, environment })}</>}
      </span>
      <span className="tests-narrow">
        {t("tests.count", { count })}
        {when !== undefined && <> · {t("tests.ranOn", when)}</>}
        {environment !== undefined && <> · {environment}</>}
      </span>
    </>
  );
}

/**
 * The screen of the tests of the repository: at its left the tree of the applications and their domains, and the views;
 * in its middle every test chosen, grouped by application, domain or level, each with what came of it last, narrowed to what came of them, to a level, to what they test — the screens or an API — and to the words
 * of a search that the address keeps, so that a person shares what they look at; at its right the preview of the test
 * chosen in the list. Its actions run every test again,
 * and the files of the tests that failed.
 *
 * @param props - The name of the project, where the console is, what the instance told, and the relaunches.
 * @returns The screen.
 */
export function TestsScreen({ project, route, state, controls, verdicts = [], relaunch, onRelaunch, relaunchAll, onRelaunchAll }: TestsScreenProps): ReactNode {
  const title = t("tests.title");
  const { tests } = state;
  const { app, domain, level, outcome, type, q: search = "", group } = route.query;
  const kept = outcome === "failed" || outcome === "passed" ? outcome : undefined;
  // Within an application, the tests are grouped by their domain unless the list asks otherwise.
  const grouping = GROUPINGS.find((candidate) => candidate === group) ?? (app === undefined ? "application" : "domain");
  const shown = (tests ?? []).filter(
    (test) =>
      (app === undefined || test.applications[0] === app) &&
      (domain === undefined || test.domain === domain) &&
      (level === undefined || test.level === level) &&
      (kept === undefined || isOutcome(verdictOf(test, verdicts), kept)) &&
      (type === undefined || typeOf(test) === type) &&
      matches(test, search),
  );
  const failing = (tests ?? []).filter((test) => verdictOf(test, verdicts) === "failed").length;
  const chosen = (tests ?? []).find((test) => test.path === route.query["test"]);
  const listed = tests !== undefined && tests.length > 0;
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
  return (
    <Page
      crumbs={[{ label: project }, { label: title }]}
      title={title}
      {...(listed ? { hint: <Lead count={tests.length} verdicts={verdicts} /> } : {})}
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
        <div className={chosen === undefined ? "tests-layout" : "tests-layout previewing"}>
          <TestsNav
            tests={tests}
            failed={(test) => verdictOf(test, verdicts) === "failed"}
            app={app}
            domain={domain}
            outcome={kept}
            hrefOf={(narrowed) => testsHref({ ...narrowed, ...(group === undefined ? {} : { group }) })}
          />
          <div className="tests-main">
            <div className="tests-toolbar">
              <form className="tests-search" role="search" onSubmit={controls.search}>
                <input type="search" name="q" defaultValue={search} aria-label={t("tests.search")} placeholder={t("tests.search")} />
              </form>
              <div className="tests-filters">
                <OutcomeFilter tests={tests} verdicts={verdicts} route={route} />
                <a className="btn tests-filter-open" href={withPanel(route, "levels")} aria-label={t("tests.filterTitle")}>
                  <Icon name="filter" />
                </a>
              </div>
              <label className="tests-grouping small muted">
                {t("tests.groupBy")}
                <select name="group" value={grouping} onChange={controls.group}>
                  {GROUPINGS.map((choice) => (
                    <option key={choice} value={choice}>
                      {t(`tests.groupings.${choice}`)}
                    </option>
                  ))}
                </select>
              </label>
              <LevelFilter tests={tests} route={route} />
              <TypeFilter tests={tests} route={route} />
            </div>
            {failures?.("tests-narrow")}
            {shown.length === 0 ? (
              <EmptyState title={t("tests.noMatch")}>{t("tests.noMatchNote")}</EmptyState>
            ) : (
              groupsOf(shown, grouping).map((grouped, rank) => <Group key={grouped.key} group={grouped} rank={rank} verdicts={verdicts} route={route} />)
            )}
          </div>
          {chosen !== undefined && <TestPreview test={chosen} last={lastOf(chosen, verdicts)} closeHref={testsHref(filterOf(route))} />}
        </div>
      )}
      {tests !== undefined && route.query["panel"] === "levels" && <LevelPanel tests={tests} route={route} />}
    </Page>
  );
}
