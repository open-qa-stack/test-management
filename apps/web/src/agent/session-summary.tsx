import { Card, OutcomeBar, Stat } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { Session } from "@open-qa-stack/domain/sessions";
import { countText, durationText, hourText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { CopyButton } from "../ui/copy-button.tsx";
import { Icon } from "../ui/icon.tsx";
import { levelName, statusCount } from "../i18n/vocabulary.ts";
import { identityOf } from "./agents.ts";
import { liveFacts } from "./live-facts.ts";
import type { LiveSession } from "./live-session.ts";
import { PhaseMark, phaseTitle } from "./phase-row.tsx";
import { groupsOf, type PhaseGroup, type PhaseView } from "./session-phases.ts";

/** How a group of phases reads on the line of the state of a session: its title, and how many passes it holds. */
function groupTitle(group: PhaseGroup): string {
  if (group.count === 1) return phaseTitle(group);
  return group.family === "plan" ? t("phases.planPasses", { count: group.count }) : `${phaseTitle(group)} × ${group.count}`;
}

/** The line of the state of the phases of a session, those of one family in a row gathered. */
function PhaseLine({ phases }: { readonly phases: readonly PhaseView[] }): ReactNode {
  if (phases.length === 0) return undefined;
  return (
    <ol className="phase-line" aria-label={t("phases.label")}>
      {groupsOf(phases).map((group, index) => (
        <li key={index} className={group.state}>
          <PhaseMark state={group.state} />
          {groupTitle(group)}
        </li>
      ))}
    </ol>
  );
}

/** What the agents of a session that goes on do now: who works, and on what, or that it waits for an agent. */
function nowText(live: LiveSession): string {
  if (live.session.state === "queued") return t("facts.waiting");
  const running = live.frame.shown.findLast(({ running, step }) => running && step.kind === "tool");
  const speaking = live.frame.speaking === undefined || live.frame.speaking === "user" ? undefined : live.frame.speaking;
  const who = speaking === undefined ? t("thread.agentsWork") : t("thread.agentWorks", { name: identityOf(speaking).name });
  return running?.step.kind === "tool" ? `${who} · ${running.step.title}` : who;
}

/** The verdicts that call for a look, in the order they are told in words. */
const TROUBLES = ["failed", "blocked", "indeterminate"] as const;

/**
 * The tests the harness closed: their count, the bar of their verdicts beside it, and under it in words the failures,
 * the tests blocked and those without a verdict, in the tone of a failure, or how many passed out of how many.
 */
function ClosedTests({ session }: { readonly session: Session }): ReactNode {
  const tests = session.result?.tests ?? [];
  const count = (verdicts: readonly string[]): number => tests.filter(({ verdict }) => verdicts.includes(verdict)).length;
  const passed = count(["passed"]);
  const failed = count(TROUBLES);
  const troubles = TROUBLES.filter((verdict) => count([verdict]) > 0).map((verdict) => statusCount(verdict, count([verdict])));
  const words = troubles.length === 0 ? t("facts.testsPassed", { passed, count: tests.length }) : troubles.join(" · ");
  return (
    <Stat
      flush
      label={t("summary.tests")}
      value={tests.length}
      {...(tests.length === 0
        ? {}
        : {
            beside: <OutcomeBar passed={passed} failed={failed} notRun={tests.length - passed - failed} size="sm" label={words} />,
            note: words,
            ...(failed === 0 ? {} : { noteTone: "ko" as const }),
          })}
    />
  );
}

/**
 * What the agents of a session that goes on do now, on a tinted line at the foot of its thread, as its boards show it:
 * who works and on what, then in words the tests the pass under way closed of those its plan holds, its level among
 * those asked, the actions the agents did, and the guardrail of its run; over a banner while its stream is cut. How
 * long it has gone on is told at the head of the page, and the state of each phase on its row.
 *
 * @param props - The session, and its phases.
 * @returns The line.
 */
export function WorkingLine({ live, phases }: { readonly live: LiveSession; readonly phases: readonly PhaseView[] }): ReactNode {
  const { guardrailMinutes, tests, level } = liveFacts(live.script, phases);
  const facts = [
    tests === undefined ? undefined : `${t("summary.closed")} ${tests.closed} ${t("summary.planned", { count: tests.planned })}`,
    level === undefined ? undefined : `${t("summary.level")} ${t("summary.rank", { rank: level.rank, count: level.count })} · ${levelName(level.name)}`,
    `${countText(live.frame.actions)} ${t("summary.actionsWord", { count: live.frame.actions })}`,
    guardrailMinutes === undefined ? undefined : t("summary.guardrail", { minutes: guardrailMinutes }),
  ].filter((fact) => fact !== undefined);
  return (
    <section className="session-now" aria-label={t("summary.label")}>
      {live.stream === "reconnecting" && (
        <p className="summary-banner warn" role="status">
          <Icon name="warning" />
          {t("session.reconnecting")}
        </p>
      )}
      <p className="summary-now" role="status">
        <span className="spinner" aria-hidden="true" />
        <span className="summary-now-what">{nowText(live)}</span>
        <span className="summary-now-facts">{facts.join(" · ")}</span>
      </p>
    </section>
  );
}

/**
 * The summary of a session that ended, at the head of its page: a card of figures side by side, two by two on a
 * phone, over the line of the state of its phases: why, when it stopped without ending, then the tests the harness
 * closed, how long it took, the work of its agents and the branch of its tests.
 *
 * @param props - The session, and its phases.
 * @returns The summary.
 */
export function SessionSummary({ live, phases }: { readonly live: LiveSession; readonly phases: readonly PhaseView[] }): ReactNode {
  const { session, frame } = live;
  const { result } = session;
  return (
    <Card padding="none" label={t("summary.label")}>
      {session.state === "interrupted" && (
        <div className="summary-banner warn">
          <Icon name="warning" />
          <p>
            <b>{t("summary.interrupted")}</b> {t("summary.kept")}
          </p>
        </div>
      )}
      <div className="summary-facts">
        <ClosedTests session={session} />
        {result !== undefined && (
          <Stat
            flush
            label={t("summary.duration")}
            value={durationText(result.durationMs)}
            note={`${hourText(session.openedAt)} → ${hourText(session.lastEventAt)}`}
          />
        )}
        <Stat
          flush
          label={t("summary.work")}
          value={countText(frame.actions)}
          note={
            result === undefined
              ? t("summary.actionsWord", { count: frame.actions })
              : t("summary.workNote", { count: frame.actions, requests: result.modelRequests })
          }
        />
        {result?.branch !== undefined && (
          <Stat
            flush
            label={t("summary.branch")}
            value={
              <span className="summary-branch">
                <code>{result.branch}</code>
                <CopyButton text={result.branch} label={t("summary.copyBranch")} />
              </span>
            }
          />
        )}
      </div>
      <PhaseLine phases={phases} />
    </Card>
  );
}
