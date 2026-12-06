import { Button, Card, Disclosure, Facts, ListRow, MetaLine, OutcomeBadge, Status, Tag } from "@open-qa-stack/ui";
import { Fragment, type FormEventHandler, type ReactNode } from "react";
import type { LaunchRequest, RepositoryTest, TestEdit, TestExecution, LastVerdict, TestVersion } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { resultHref } from "../executions/executions-paths.ts";
import { VerdictBadge } from "../executions/verdicts.tsx";
import { dateText, durationText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { levelName, originName, statusName } from "../i18n/vocabulary.ts";
import { applicationName } from "../applications/application-names.ts";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { testsHref } from "./tests-screen.tsx";
import { hrefTo, withPanel, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { REPORT_PANEL, TESTS_PATH, testHref } from "./tests-paths.ts";
import { TestRelaunch, type RelaunchState } from "./test-relaunch.tsx";
import { TestCode } from "./test-code.tsx";
import { TestFailure } from "./test-failure.tsx";
import type { QualifyingState } from "./failure-qualification.tsx";
import { DefectReportPanel, type DefectReporting } from "../defects/defect-report-panel.tsx";
import { TestSteps } from "./test-steps.tsx";
import { TestEditPanel } from "./test-edit-panel.tsx";
import type { TextSaving } from "./test-text-panel.tsx";

/** How many of the latest executions the summary of a test counts. */
export const HISTORY_SIZE = 10;

/** What the card of a test is drawn from. */
export interface TestScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** The path of the test, as the address gives it. */
  readonly path: string;
  /** Where the console is, which tells the panel open: the title, or a step by its number. */
  readonly route: Route;
  /** What the instance told of the tests of the repository, among which this one. */
  readonly tests: PolledState<readonly RepositoryTest[]>;
  /** What the instance told of the executions of the test, the latest first. */
  readonly executions: PolledState<readonly TestExecution[]>;
  /** What came of the tests of the repository the last time each ran. */
  readonly verdicts?: readonly LastVerdict[];
  /** What the instance told of the versions of the test, the latest first. */
  readonly versions: PolledState<readonly TestVersion[]>;
  /** What the instance told of the text of the file of the test. */
  readonly source: PolledState<string>;
  /** Where the saving of a change to the test stands. */
  readonly saving: TextSaving;
  /** Changes the test: its own title, or the text of one of its steps. */
  readonly onChange: (test: RepositoryTest, edit: TestEdit) => void;
  /** Where its relaunch stands; none offers it. */
  readonly relaunch?: RelaunchState;
  /** Runs it again, against the environment chosen, if any. */
  readonly onRelaunch?: (where: Pick<LaunchRequest, "environment">) => void;
  /** Where the reporting of a defect of it stands. */
  readonly reporting?: DefectReporting;
  /** Reports a defect of it, from the form of its panel. */
  readonly onReport?: FormEventHandler<HTMLFormElement>;
  /** Where the qualification of its last failure stands. */
  readonly qualifying?: QualifyingState;
  /** Qualifies its last failure, from the form of the failure. */
  readonly onQualify?: FormEventHandler<HTMLFormElement>;
}

/** What the tags of the test say of it: its applications, its domain and functionality, its level and what it tests. */
function Details({ test }: { readonly test: RepositoryTest }): ReactNode {
  const type = test.kind === "api" ? t("tests.types.api") : test.kind === "visual" ? t("tests.visual") : t("tests.types.web");
  return (
    <Card title={t("test.details")}>
      <Facts
        items={[
          ...(test.applications.length === 0
            ? []
            : [
                {
                  term: t(test.applications.length === 1 ? "test.facts.application" : "test.facts.applications"),
                  value: (
                    <span className="test-applications">
                      {test.applications.map((id) => (
                        <ApplicationSwatch key={id} id={id} />
                      ))}
                    </span>
                  ),
                },
              ]),
          ...(test.domain === undefined ? [] : [{ term: t("test.facts.domain"), value: test.domain }]),
          ...(test.feature === undefined ? [] : [{ term: t("test.facts.feature"), value: test.feature }]),
          ...(test.level === undefined ? [] : [{ term: t("test.facts.level"), value: levelName(test.level) }]),
          { term: t("test.facts.type"), value: type },
        ]}
      />
    </Card>
  );
}

/** What the head of the page says of the test: what came of it last, its level and what it tests. */
function Meta({ test, latest }: { readonly test: RepositoryTest | undefined; readonly latest: TestExecution | undefined }): ReactNode {
  const verdict = latest?.result.verdict;
  const type = test?.kind === "api" ? t("tests.types.api") : test?.kind === "visual" ? t("tests.visual") : t("tests.types.web");
  return (
    <MetaLine
      items={[
        verdict === undefined ? (
          <OutcomeBadge key="outcome" outcome="not-run">
            {t("test.neverRun")}
          </OutcomeBadge>
        ) : (
          <OutcomeBadge key="outcome" outcome={verdict === "failed" ? "failed" : verdict === "skipped" ? "not-run" : "passed"}>
            {statusName(verdict)}
          </OutcomeBadge>
        ),
        ...(test === undefined
          ? []
          : [
              <span key="tags" className="test-tags">
                {test.level !== undefined && <Tag>{levelName(test.level)}</Tag>}
                <Tag>{type}</Tag>
              </span>,
            ]),
      ]}
    />
  );
}

/**
 * Where the test stands among those that failed last, in the order of the list of the tests, and the links to the one
 * before and the one after: none for a test that did not fail last.
 */
function FailureNavigation({
  path,
  tests,
  verdicts,
}: {
  readonly path: string;
  readonly tests: readonly RepositoryTest[];
  readonly verdicts: readonly LastVerdict[];
}): ReactNode {
  const failing = [
    ...new Set(
      tests
        .filter((test) => verdicts.some((verdict) => verdict.verdict === "failed" && verdict.path === test.path && verdict.title === test.title))
        .map((test) => test.path),
    ),
  ];
  const rank = failing.indexOf(path);
  if (rank < 0) return null;
  const before = failing[rank - 1];
  const after = failing[rank + 1];
  return (
    <nav className="test-failures" aria-label={t("test.failures.label")}>
      <span className="small muted">{t("test.failures.rank", { rank: rank + 1, count: failing.length })}</span>
      {before === undefined ? (
        <span className="btn sm" aria-disabled="true">
          <Icon name="collapse" />
        </span>
      ) : (
        <a className="btn sm" href={testHref(before)} aria-label={t("test.failures.before")}>
          <Icon name="collapse" />
        </a>
      )}
      {after === undefined ? (
        <span className="btn sm test-failures-next" aria-disabled="true">
          <Icon name="collapse" />
        </span>
      ) : (
        <a className="btn sm test-failures-next" href={testHref(after)} aria-label={t("test.failures.after")}>
          <Icon name="collapse" />
        </a>
      )}
    </nav>
  );
}

/** What came of the test lately: when it ran last, how many of its latest executions passed when there were several, and the way to the latest result. */
function Summary({ path, executions }: { readonly path: string; readonly executions: readonly TestExecution[] }): ReactNode {
  const [latest] = executions;
  if (latest === undefined)
    return (
      <Card>
        <EmptyState title={t("test.neverRun")}>{t("test.neverRunNote")}</EmptyState>
      </Card>
    );
  const recent = executions.slice(0, HISTORY_SIZE);
  const passed = recent.filter(({ result }) => result.verdict === "passed" || result.verdict === "flaky").length;
  return (
    <Card>
      <div className="test-summary">
        <div className="grow">
          <b>{t("test.lastRun", { date: dateText(latest.ranAt) })}</b>
          {recent.length > 1 && <div className="small muted">{t("test.rate", { passed, count: recent.length })}</div>}
        </div>
        <span className="test-dots" role="img" aria-label={t("test.history")}>
          {recent.toReversed().map(({ id, result }, rank) => (
            <span key={`${id}-${rank}`} className={`test-dot ${result.verdict}`} title={statusName(result.verdict)} />
          ))}
        </span>
        <Button href={resultHref(latest.id, path)}>{t("test.lastResult")}</Button>
      </div>
    </Card>
  );
}

/**
 * The executions of the test, the latest first, each with the version of the test and the commit it ran at — said not
 * committed when the test differed from it —, leading to what came of the test there.
 */
function History({ path, title, executions }: { readonly path: string; readonly title: string; readonly executions: readonly TestExecution[] }): ReactNode {
  if (executions.length === 0) return null;
  return (
    <Card title={t("test.executions")} actions={<span className="test-card-count">{t("test.executionsHint", { count: executions.length })}</span>}>
      {executions.map((execution, rank) => (
        <ListRow
          key={`${execution.id}-${rank}`}
          flush
          chevron={false}
          href={resultHref(execution.id, path)}
          leading={<VerdictBadge verdict={execution.result.verdict} />}
          title={
            <>
              {dateText(execution.ranAt)}
              <span className="test-run-facts">
                {[
                  ...(execution.result.title === title ? [] : [execution.result.title]),
                  originName(execution.origin),
                  ...(execution.environment === undefined ? [] : [execution.environment]),
                  ...(execution.result.version === undefined
                    ? []
                    : [
                        // The commit a version ran at is told to the reader who looks for it.
                        <span key="version" {...(execution.commit === undefined ? {} : { title: execution.commit.slice(0, 7) })}>
                          {t("test.versionShort", { number: execution.result.version })}
                        </span>,
                      ]),
                  ...(execution.result.committed === false ? [t("test.uncommitted")] : []),
                  durationText(execution.result.durationMs),
                ].map((fact, rank) => (
                  <Fragment key={rank}>
                    {rank > 0 && " · "}
                    {fact}
                  </Fragment>
                ))}
              </span>
            </>
          }
          trailing={<span className="test-run-link">{t("test.seeRun")}</span>}
        />
      ))}
    </Card>
  );
}

/** The versions of the test, the latest first, each with the commit it was first run committed at, when it was. */
function Versions({ title, versions }: { readonly title: string; readonly versions: readonly TestVersion[] }): ReactNode {
  if (versions.length === 0) return null;
  return (
    <Card title={t("test.versions")} actions={<span className="test-card-count">{t("test.versionsHint", { count: versions.length })}</span>}>
      {versions.map((version) => (
        <ListRow
          key={`${version.title}-${version.number}`}
          flush
          title={
            <>
              <span {...(version.commit === undefined ? {} : { title: version.commit.slice(0, 7) })}>{t("test.version", { number: version.number })}</span>
              {version.title !== title && <span className="test-run-facts">{version.title}</span>}
            </>
          }
          description={t("test.versionSince", { date: dateText(version.since), count: version.executions })}
          {...(version.commit === undefined
            ? {
                trailing: (
                  <span title={t("test.uncommittedNote")}>
                    <Status tone="outline">{t("test.uncommitted")}</Status>
                  </span>
                ),
              }
            : {})}
        />
      ))}
    </Card>
  );
}

/**
 * The card of a test: in its head, what came of it last, its level and what it tests, the way through the tests that
 * failed and its run; then, when it failed, the failure in a sentence and what to do; what it checks, step by step;
 * each of its executions, at the version it ran, leading to what came of it there; its versions; and at its side what
 * its tags say of it and its technical details — its path, its tags and its code. Its title and the text of each of its
 * steps are changed in a panel.
 *
 * @param props - The name of the project, the path of the test, the route, what the instance told, and what changes the test.
 * @returns The screen.
 */
export function TestScreen({
  project,
  path,
  route,
  tests,
  executions,
  verdicts = [],
  versions,
  source,
  saving,
  onChange,
  relaunch,
  onRelaunch,
  reporting = { pending: false },
  onReport,
  qualifying = { pending: false },
  onQualify,
}: TestScreenProps): ReactNode {
  const test = tests.value?.find((candidate) => candidate.path === path);
  const title = test?.title ?? path;
  const ran = executions.value;
  const app = test?.applications[0];
  return (
    <Page
      crumbs={[
        { label: project },
        { label: t("tests.title"), href: hrefTo(TESTS_PATH) },
        ...(app === undefined ? [] : [{ label: applicationName(app), href: testsHref({ app }) }]),
        ...(app === undefined || test?.domain === undefined ? [] : [{ label: test.domain, href: testsHref({ app, domain: test.domain }) }]),
        { label: title },
      ]}
      title={
        <>
          {title}
          {test !== undefined && (
            <a className="test-title-edit" href={withPanel(route, "title")} aria-label={t("test.editTitle")} title={t("test.editTitle")}>
              <Icon name="pen" />
            </a>
          )}
        </>
      }
      {...(ran === undefined ? {} : { hint: <Meta test={test} latest={ran[0]} /> })}
      actions={
        <>
          <FailureNavigation path={path} tests={tests.value ?? []} verdicts={verdicts} />
          {relaunch !== undefined && onRelaunch !== undefined && <TestRelaunch state={relaunch} onLaunch={onRelaunch} />}
        </>
      }
    >
      {tests.value === undefined || ran === undefined ? (
        <EmptyState title={t("test.reading")}>
          <span role="status">{tests.unread ?? executions.unread ?? t("test.readingNote")}</span>
        </EmptyState>
      ) : (
        <div className="test-page">
          <div className="test-page-column">
            {ran[0]?.result.verdict === "failed" ? (
              <TestFailure
                path={path}
                steps={test?.steps.length ?? 0}
                latest={ran[0]}
                qualifying={qualifying}
                onQualify={onQualify}
                {...(test === undefined ? {} : { report: withPanel(route, REPORT_PANEL) })}
              />
            ) : (
              <Summary path={path} executions={ran} />
            )}
            {test === undefined && <EmptyState title={t("test.unknown")}>{t("test.unknownNote")}</EmptyState>}
            {test !== undefined && (
              <TestSteps
                test={test}
                editHref={(number) => withPanel(route, `step:${number}`)}
                {...(ran[0]?.result.failure === undefined ? {} : { failure: ran[0].result.failure })}
              />
            )}
            <History path={path} title={title} executions={ran} />
            <Versions title={title} versions={versions.value ?? []} />
          </div>
          <aside className="test-page-column" aria-label={t("test.details")}>
            {test !== undefined && <Details test={test} />}
            <Disclosure title={t("technicalDetails")} hint={t("test.technicalHint")}>
              <span className="mono small">{path}</span>
              {test !== undefined && test.tags.length > 0 && (
                <span className="test-tag-list">
                  {test.tags.map((tag) => (
                    <Tag key={tag} code>
                      {tag}
                    </Tag>
                  ))}
                </span>
              )}
              {test !== undefined && <TestCode source={source} />}
            </Disclosure>
          </aside>
          {test !== undefined && <TestEditPanel test={test} route={route} tests={tests.value} saving={saving} onChange={onChange} />}
          {test !== undefined && route.query["panel"] === REPORT_PANEL && ran[0]?.result.verdict === "failed" && (
            <DefectReportPanel
              title={test.title}
              latest={ran[0]}
              close={withPanel(route)}
              reporting={reporting}
              {...(onReport === undefined ? {} : { onSubmit: onReport })}
            />
          )}
        </div>
      )}
    </Page>
  );
}
