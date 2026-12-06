import type { ReactNode } from "react";
import type { Session } from "@open-qa-stack/domain/sessions";
import { Mark } from "@open-qa-stack/ui";
import { t } from "../i18n/i18n.ts";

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
  /** Whether the words beside it say the state already, so that a screen reader does not read it twice. */
  readonly told?: boolean;
}

/**
 * The words of the state of the agents: available, or how many sessions are at work.
 *
 * @param busy - How many sessions of the agents are at work.
 * @returns The words.
 */
export function agentsText(busy: number): string {
  return busy === 0 ? t("shell.agents.idle") : t("shell.agents.busy", { count: busy });
}

/**
 * The mark of the console, which tells whether its agents are at work: at rest it stands alone, its light green; at
 * work a card per session stacks behind it, three at most, its light pulsing blue.
 *
 * @param props - How many sessions are at work, and whether the words beside it already say it.
 * @returns The mark, named to a screen reader by what it tells unless the words beside it do.
 */
export function AgentsMark({ busy, told = false }: AgentsMarkProps): ReactNode {
  return <Mark state={busy === 0 ? "idle" : "busy"} tasks={busy} {...(told ? {} : { label: agentsText(busy) })} />;
}
