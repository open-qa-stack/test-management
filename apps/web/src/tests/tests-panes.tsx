import type { ReactNode } from "react";
import { stepWording, type LastVerdict, type RepositoryTest } from "@open-qa-stack/domain/sessions";
import {
  Button,
  Card,
  Count,
  Filters,
  ListRow,
  Monogram,
  Notice,
  OutcomeBadge,
  OutcomeIcon,
  Steps,
  Tag,
  Tree,
  TreeHeading,
  TreeItem,
  type Step,
} from "@open-qa-stack/ui";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { applicationCategory, applicationName } from "../applications/application-names.ts";
import { dayText, hourText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { LEVELS, levelName, statusName } from "../i18n/vocabulary.ts";
import { Icon } from "../ui/icon.tsx";
import { testHref } from "./tests-paths.ts";

/** How the tree ranges the tests: by the application they act on, then their domain; or by their level. */
export type TreeView = "application" | "level";

/** What the list is narrowed to, as the tree chooses it. */
export interface TreeChoice {
  readonly app?: string | undefined;
  readonly domain?: string | undefined;
  readonly level?: string | undefined;
  readonly outcome?: string | undefined;
}

/** What the tree of the screen of the tests is drawn from. */
export interface TestsNavProps {
  /** Every test of the repository. */
  readonly tests: readonly RepositoryTest[];
  /** What came of each test last; none for a test that never ran. */
  readonly verdict: (test: RepositoryTest) => LastVerdict | undefined;
  /** How the tree ranges the tests. */
  readonly view: TreeView;
  /** What the list is narrowed to. */
  readonly chosen: TreeChoice;
  /** The link to the list narrowed to a choice of the tree, ranged as it is. */
  readonly hrefOf: (choice: TreeChoice) => string;
  /** The link to the tree ranged another way. */
  readonly viewHref: (view: TreeView) => string;
}

/** An entry of the tree, as a desktop draws it in a tree and a phone in a list. */
interface Entry {
  readonly key: string;
  readonly label: string;
  readonly href: string;
  readonly current: boolean;
  /** The tests under it. */
  readonly tests: readonly RepositoryTest[];
  /** The application it stands for, if any. */
  readonly app?: string;
  /** Whether it holds entries, and whether they show. */
  readonly folder?: "open" | "closed";
  readonly depth?: 0 | 1;
}

/** The tests of the repository whose first application is one. */
function ofApp(tests: readonly RepositoryTest[], app: string): readonly RepositoryTest[] {
  return tests.filter((test) => test.applications[0] === app);
}

/** The entries of the tree under every test, ranged as asked: the applications, the one chosen unfolded on its domains; or the levels. */
function entriesOf({ tests, view, chosen, hrefOf }: TestsNavProps): readonly Entry[] {
  if (view === "level") {
    return LEVELS.map((level) => ({
      key: level,
      label: levelName(level),
      href: hrefOf({ level }),
      current: chosen.level === level,
      tests: tests.filter((test) => test.level === level),
    })).filter((entry) => entry.tests.length > 0);
  }
  const applications = [...new Set(tests.flatMap((test) => test.applications.slice(0, 1)))];
  return applications.flatMap((app): readonly Entry[] => {
    const held = ofApp(tests, app);
    const domains = [...new Set(held.flatMap((test) => (test.domain === undefined ? [] : [test.domain])))];
    const open = chosen.app === app;
    const entry: Entry = {
      key: app,
      label: applicationName(app),
      href: hrefOf({ app }),
      current: open && chosen.domain === undefined,
      tests: held,
      app,
      ...(domains.length === 0 ? {} : { folder: open ? "open" : "closed" }),
    };
    if (!open) return [entry];
    return [
      entry,
      ...domains.map((domain): Entry => {
        // A domain holds the functionalities the list groups its tests by: it points to them, and never unfolds in the tree.
        return {
          key: `${app}/${domain}`,
          label: domain,
          href: hrefOf({ app, domain }),
          current: chosen.domain === domain,
          tests: held.filter((test) => test.domain === domain),
          depth: 1,
          folder: "closed",
        };
      }),
    ];
  });
}

/**
 * The tree at the left of the screen of the tests: every test, then each application with the failures of its tests,
 * the application chosen unfolded on its domains, or each level of the pyramid; then the views, the tests that failed
 * and those never run. Each entry is an address. A phone lists the same entries on cards, each with how many tests it
 * holds, and opens the list only once one is chosen.
 *
 * @param props - The tests, what came of them, how the tree ranges them, what is chosen, and the links.
 * @returns The tree.
 */
export function TestsNav(props: TestsNavProps): ReactNode {
  const { tests, verdict, view, chosen, hrefOf, viewHref } = props;
  const failures = (held: readonly RepositoryTest[]): number => held.filter((test) => verdict(test)?.verdict === "failed").length;
  const never = tests.filter((test) => verdict(test) === undefined);
  const count = (held: readonly RepositoryTest[]): ReactNode => {
    const failed = failures(held);
    return failed === 0 ? undefined : <Count value={failed} tone="ko" label={t("shell.counts.tests", { count: failed })} />;
  };
  const entries = entriesOf(props);
  const latest = tests
    .map(verdict)
    .filter((last) => last?.verdict === "failed")
    .reduce<LastVerdict | undefined>((found, last) => (found === undefined || (last !== undefined && last.ranAt > found.ranAt) ? last : found), undefined);
  const views = [
    {
      key: "failed",
      label: t("tests.pane.failing"),
      href: hrefOf({ outcome: "failed" }),
      current: chosen.outcome === "failed",
      held: tests.filter((test) => verdict(test)?.verdict === "failed"),
      icon: "failed" as const,
      note: latest === undefined ? undefined : t("tests.pane.failingSince", { day: dayText(latest.ranAt), hour: hourText(latest.ranAt) }),
    },
    {
      key: "never",
      label: t("tests.pane.never"),
      href: hrefOf({ outcome: "never" }),
      current: chosen.outcome === "never",
      held: never,
      icon: "not-run" as const,
      note: t("tests.count", { count: never.length }),
    },
  ];
  const all = chosen.app === undefined && chosen.level === undefined && chosen.outcome === undefined;
  return (
    <div className="tests-nav">
      <Filters
        look="segmented"
        label={t("tests.pane.treeView")}
        items={(["application", "level"] as const).map((choice) => ({
          label: t(`tests.pane.by.${choice}`),
          href: viewHref(choice),
          current: view === choice,
        }))}
      />
      <div className="tests-nav-tree">
        <Tree label={t("tests.pane.tree")}>
          <TreeItem label={t("tests.pane.allTests")} href={hrefOf({})} current={all} trailing={count(tests)} />
          <span className="tests-nav-gap" />
          {entries.map((entry) => (
            <TreeItem
              key={entry.key}
              label={entry.label}
              href={entry.href}
              current={entry.current}
              depth={entry.depth ?? 0}
              {...(entry.folder === undefined ? {} : { folder: entry.folder })}
              {...(entry.app === undefined ? {} : { leading: <ApplicationSwatch id={entry.app} named={false} /> })}
              trailing={count(entry.tests)}
            />
          ))}
          <TreeHeading>{t("tests.pane.views")}</TreeHeading>
          {views.map((shown) => (
            <TreeItem key={shown.key} label={shown.label} href={shown.href} current={shown.current} trailing={count(shown.held)} />
          ))}
        </Tree>
      </div>
      <div className="tests-nav-list">
        <Card padding="none">
          {entries
            .filter((entry) => entry.depth === undefined)
            .map((entry) => (
              <ListRow
                key={entry.key}
                {...(entry.app === undefined
                  ? {}
                  : {
                      leading: (
                        <Monogram
                          kind="application"
                          category={applicationCategory(entry.app)}
                          name={entry.label}
                          light={failures(entry.tests) > 0 ? "ko" : "ok"}
                          decorative
                        />
                      ),
                    })}
                title={entry.label}
                description={t("tests.count", { count: entry.tests.length })}
                trailing={count(entry.tests)}
                href={entry.href}
              />
            ))}
        </Card>
        <h2 className="tests-nav-heading">{t("tests.pane.views")}</h2>
        <Card padding="none">
          {views.map((shown) => (
            <ListRow
              key={shown.key}
              leading={<OutcomeIcon outcome={shown.icon} label={shown.label} />}
              title={shown.label}
              {...(shown.note === undefined ? {} : { description: shown.note })}
              trailing={count(shown.held)}
              href={shown.href}
            />
          ))}
        </Card>
      </div>
    </div>
  );
}

/** What the preview of a test is drawn from. */
export interface TestPreviewProps {
  readonly test: RepositoryTest;
  /** What came of it the last time it ran; none for a test that never ran. */
  readonly last?: LastVerdict | undefined;
  /** The link that closes the preview, which a phone shows over the list. */
  readonly closeHref: string;
  /** What runs it again, first among its actions; none where the page cannot. */
  readonly relaunch?: ReactNode;
}

/** The steps of a test as the preview tells them: what each does, the calls it makes, and, past a failure, that it was not played. */
function stepsOf(test: RepositoryTest, failure: LastVerdict["failure"]): readonly Step[] {
  const failedAt = failure?.step?.number;
  return test.steps.map((title, rank) => {
    const number = rank + 1;
    const calls = test.requests?.[rank] ?? [];
    const failed = failedAt === number;
    const notes = [
      ...calls.map((call) => (
        <span key={call} className="tests-step-call">
          {call}
        </span>
      )),
      ...(failed && failure?.expected !== undefined && failure.received !== undefined
        ? [<span key="compared">{t("tests.pane.compared", { expected: failure.expected, received: failure.received })}</span>]
        : []),
      ...(failed
        ? [
            <span key="failed" className="tests-step-ko">
              {t("tests.pane.nonCompliant", { message: failure?.message ?? statusName("failed") })}
            </span>,
          ]
        : []),
      ...(failedAt !== undefined && number > failedAt
        ? [
            <span key="skipped" className="tests-step-skipped">
              {t("tests.pane.notPlayed", { step: failedAt })}
            </span>,
          ]
        : []),
    ];
    return {
      title: stepWording(title).text,
      ...(notes.length === 0 ? {} : { description: notes }),
      state: failed ? "failed" : "todo",
    };
  });
}

/**
 * The preview of the test chosen in the list, beside it from a desktop and over it on a phone: what came of it last
 * and when, its application, its level and its type, why it failed in a sentence, the actions that run it again and
 * open its page, and what it checks, step by step, the step it failed at marked and those after it said not played.
 *
 * @param props - The test, what came of it last, the link that closes the preview, and what runs it again.
 * @returns The preview.
 */
export function TestPreview({ test, last, closeHref, relaunch }: TestPreviewProps): ReactNode {
  const failure = last?.verdict === "failed" ? last.failure : undefined;
  const failed = last?.verdict === "failed";
  const app = test.applications[0];
  const type = test.kind === "api" ? t("tests.types.api") : test.kind === "visual" ? t("tests.visual") : t("tests.types.web");
  return (
    <aside className="tests-preview" aria-label={t("tests.pane.preview")}>
      <div className="tests-preview-head">
        {last === undefined ? (
          <OutcomeBadge outcome="not-run">{t("test.neverRun")}</OutcomeBadge>
        ) : (
          <OutcomeBadge outcome={failed ? "failed" : "passed"}>{statusName(last.verdict)}</OutcomeBadge>
        )}
        {last !== undefined && <span className="tests-preview-when">{t("tests.pane.ranOn", { day: dayText(last.ranAt), hour: hourText(last.ranAt) })}</span>}
        <a className="btn ghost sm tests-preview-close" href={closeHref} aria-label={t("tests.pane.closePreview")}>
          <Icon name="close" />
        </a>
      </div>
      <h2 className="tests-preview-title">{test.title}</h2>
      <div className="tests-preview-tags">
        {app !== undefined && <ApplicationSwatch id={app} />}
        {app !== undefined && (
          <span className="tests-dot" aria-hidden="true">
            ·
          </span>
        )}
        {test.level !== undefined && <Tag>{levelName(test.level)}</Tag>}
        <Tag>{type}</Tag>
      </div>
      {failed && (
        <Notice tone="ko" title={failure?.message ?? statusName("failed")}>
          {failure?.step === undefined ? t("tests.pane.failedNoStep") : t("tests.failedAt", { step: failure.step.number })}
        </Notice>
      )}
      <div className="tests-preview-actions">
        {relaunch}
        <Button href={testHref(test.path)}>{t("tests.pane.openTest")}</Button>
      </div>
      <section className="tests-preview-steps">
        <h3>{t("tests.pane.whatItChecks")}</h3>
        <Steps ruled label={t("tests.pane.whatItChecks")} steps={stepsOf(test, failure)} />
      </section>
    </aside>
  );
}
