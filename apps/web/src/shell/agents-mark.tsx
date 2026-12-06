import type { ReactNode } from "react";
import type { Session } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";

/** The most cards the mark stacks behind itself, however many sessions run. */
const MOST_CARDS = 3;

/**
 * Counts the sessions of the agents at work: those the instance runs or has queued, unless a person paused them.
 *
 * @param sessions - The sessions of the project, once the API listed them.
 * @returns How many are at work; none before the API listed them.
 */
export function busyOf(sessions: readonly Session[] | undefined): number {
  return (sessions ?? []).filter((session) => (session.state === "running" || session.state === "queued") && session.paused !== true).length;
}

/** What the mark tells. */
export interface AgentsMarkProps {
  /** How many sessions of the agents are at work. */
  readonly busy: number;
}

/**
 * The mark of the console, which tells whether its agents are at work. At rest it stands alone, its light in the tone
 * of what is done; at work a card per session stacks behind it, three at most, and its light takes the tone of work.
 *
 * @param props - How many sessions are at work.
 * @returns The mark, named to a screen reader by what it tells.
 */
export function AgentsMark({ busy }: AgentsMarkProps): ReactNode {
  const cards = Math.min(busy, MOST_CARDS);
  return (
    <span
      className={busy === 0 ? "agents-mark" : "agents-mark busy"}
      role="img"
      aria-label={busy === 0 ? t("shell.agents.idle") : t("shell.agents.busy", { count: busy })}
    >
      {Array.from({ length: cards }, (_, rank) => (
        <span key={rank} className="mark-card" />
      ))}
      <span className="mark-face">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 12.5l3.5 3.5 7.5-8.5" />
        </svg>
      </span>
      <span className="mark-light" />
    </span>
  );
}
