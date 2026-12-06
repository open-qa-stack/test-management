import type { ReactNode } from "react";
import { stepWording, type LastVerdict, type RepositoryTest } from "@open-qa-stack/domain/sessions";
import { Count, Icon } from "@open-qa-stack/ui";
import { ApplicationMark } from "../applications/application-mark.tsx";
import { applicationName } from "../applications/application-names.ts";
import { t } from "../i18n/i18n.ts";
import { levelName, statusName } from "../i18n/vocabulary.ts";
import { Badge } from "../ui/badge.tsx";
import { testHref } from "./tests-paths.ts";

/** A link of the tree: where it leads, whether it is the one shown, and the failures under it. */
interface TreeLink {
  readonly label: string;
  readonly href: string;
  readonly current: boolean;
  readonly failed: number;
}

/** What the tree of the screen of the tests is drawn from. */
export interface TestsNavProps {
  /** Every test of the repository. */
  readonly tests: readonly RepositoryTest[];
  /** Whether each test failed the last time it ran. */
  readonly failed: (test: RepositoryTest) => boolean;
  /** The application and the domain chosen, if any. */
  readonly app?: string | undefined;
  readonly domain?: string | undefined;
  /** The outcome the list is narrowed to, if any. */
  readonly outcome?: string | undefined;
  /** The link to the list narrowed to an application, a domain and an outcome. */
  readonly hrefOf: (narrowed: { readonly app?: string; readonly domain?: string; readonly outcome?: string }) => string;
}

/** An entry of the tree: the picture of its application, its name, the failures under it, marked when it is the one shown. */
function Entry({ link, depth = 0, app }: { readonly link: TreeLink; readonly depth?: number; readonly app?: string }): ReactNode {
  return (
    <a className={depth === 0 ? "tests-nav-entry" : "tests-nav-entry nested"} href={link.href} {...(link.current ? { "aria-current": "page" } : {})}>
      {app !== undefined && <ApplicationMark id={app} size="sm" />}
      <span className="tests-nav-label">{link.label}</span>
      {link.failed > 0 && <Count value={link.failed} tone="ko" label={t("shell.counts.tests", { count: link.failed })} />}
    </a>
  );
}

/**
 * The tree at the left of the screen of the tests: every test, then each application with the failures of its tests,
 * the application chosen unfolded on its domains; then the views, the tests that fail and those that pass. Each entry
 * is an address.
 *
 * @param props - The tests, what failed, what is chosen, and the link to a choice.
 * @returns The tree.
 */
export function TestsNav({ tests, failed, app, domain, outcome, hrefOf }: TestsNavProps): ReactNode {
  const applications = [...new Set(tests.flatMap((test) => test.applications.slice(0, 1)))];
  const failures = (kept: readonly RepositoryTest[]): number => kept.filter(failed).length;
  const ofApp = (id: string): readonly RepositoryTest[] => tests.filter((test) => test.applications[0] === id);
  const domains = app === undefined ? [] : [...new Set(ofApp(app).flatMap((test) => (test.domain === undefined ? [] : [test.domain])))];
  return (
    <nav className="tests-nav" aria-label={t("tests.pane.tree")}>
      <Entry link={{ label: t("tests.pane.allTests"), href: hrefOf({}), current: app === undefined && outcome === undefined, failed: failures(tests) }} />
      {applications.map((id) => (
        <div key={id} className="tests-nav-app">
          <Entry
            app={id}
            link={{ label: applicationName(id), href: hrefOf({ app: id }), current: app === id && domain === undefined, failed: failures(ofApp(id)) }}
          />
          {app === id &&
            domains.map((name) => (
              <Entry
                key={name}
                depth={1}
                link={{
                  label: name,
                  href: hrefOf({ app: id, domain: name }),
                  current: domain === name,
                  failed: failures(ofApp(id).filter((test) => test.domain === name)),
                }}
              />
            ))}
        </div>
      ))}
      <h2 className="grp">{t("tests.pane.views")}</h2>
      <Entry link={{ label: t("tests.pane.failing"), href: hrefOf({ outcome: "failed" }), current: outcome === "failed", failed: failures(tests) }} />
      <Entry link={{ label: t("tests.pane.passing"), href: hrefOf({ outcome: "passed" }), current: outcome === "passed", failed: 0 }} />
    </nav>
  );
}

/** What the preview of a test is drawn from. */
export interface TestPreviewProps {
  readonly test: RepositoryTest;
  /** What came of it the last time it ran; none for a test that never ran. */
  readonly last?: LastVerdict | undefined;
  /** The link that closes the preview, which a phone shows over the list. */
  readonly closeHref: string;
}

/**
 * The preview of the test chosen in the list, beside it from a desktop and over it on a phone: what came of it last,
 * why it failed, the link to its page, and what it checks, step by step, the step it failed at marked.
 *
 * @param props - The test, what came of it last, and the link that closes the preview.
 * @returns The preview.
 */
export function TestPreview({ test, last, closeHref }: TestPreviewProps): ReactNode {
  const failure = last?.verdict === "failed" ? last.failure : undefined;
  const failedAt = failure?.step?.number;
  return (
    <aside className="tests-preview" aria-label={t("tests.pane.preview")}>
      <div className="tests-preview-head">
        {last === undefined ? (
          <Badge tone="neutral">{t("test.neverRun")}</Badge>
        ) : (
          <Badge tone={last.verdict === "failed" ? "ko" : "ok"}>{statusName(last.verdict)}</Badge>
        )}
        <a className="btn ghost sm tests-preview-close" href={closeHref} aria-label={t("tests.pane.closePreview")}>
          <Icon name="close" />
        </a>
      </div>
      <h2 className="tests-preview-title">{test.title}</h2>
      <p className="small muted">
        {[test.applications.map(applicationName).join(", "), test.level === undefined ? undefined : levelName(test.level)]
          .filter((part) => part !== undefined && part !== "")
          .join(" · ")}
      </p>
      {failure !== undefined && (
        <div className="tests-preview-failure">
          <b>{failure.message ?? statusName("failed")}</b>
          {failure.expected !== undefined && failure.received !== undefined && (
            <span className="small">{t("tests.compared", { expected: failure.expected, received: failure.received })}</span>
          )}
        </div>
      )}
      <a className="btn primary" href={testHref(test.path)}>
        {t("tests.pane.openTest")}
      </a>
      <h3 className="grp">{t("tests.pane.whatItChecks")}</h3>
      <ol className="tests-preview-steps">
        {test.steps.map((step, rank) => (
          <li key={rank} className={failedAt === rank + 1 ? "failed" : undefined}>
            <span className="tests-preview-number">{rank + 1}</span>
            <span>
              {stepWording(step).text}
              {failedAt === rank + 1 && <span className="small tests-preview-here">{t("tests.pane.failedStep")}</span>}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
