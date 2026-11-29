import type { SessionScript } from "@open-qa-stack/domain/sessions";
import type { PhaseView } from "./session-phases.ts";

/** Where a pass of a session that goes on is, as its thread tells it. */
export interface LiveFacts {
  /** The guardrail of its run, in minutes, when its scope told it. */
  readonly guardrailMinutes?: number;
  /** The tests the plan of the pass under way holds, and how many of them the pass closed; none before a plan. */
  readonly tests?: { readonly closed: number; readonly planned: number };
  /** The level of the pass under way among the levels asked, from 1, and its name; none before a plan. */
  readonly level?: { readonly rank: number; readonly count: number; readonly name: string };
}

/**
 * Reads where a session that goes on is: the guardrail of its run, the tests of the pass under way, and its level.
 *
 * @remarks
 * The pass under way is that of the last plan the harness accepted: its tests are its scenarios, and those closed are the
 * tests written in the last phase. Its level is that of its scenarios, ranked among the levels its scope asks for.
 *
 * @param script - The thread of the session.
 * @param phases - Its phases, the last one under way.
 * @returns What is known of it.
 */
export function liveFacts(script: SessionScript, phases: readonly PhaseView[]): LiveFacts {
  const scope = script.steps.findLast((step) => step.kind === "scope");
  const plan = script.steps.findLast((step) => step.kind === "plan");
  const name = plan?.scenarios[0]?.level;
  const levels = scope?.levels ?? [];
  return {
    ...(scope?.guardrailMinutes === undefined ? {} : { guardrailMinutes: scope.guardrailMinutes }),
    ...(plan === undefined ? {} : { tests: { closed: phases.at(-1)?.written ?? 0, planned: plan.scenarios.length } }),
    ...(name === undefined || !levels.includes(name) ? {} : { level: { rank: levels.indexOf(name) + 1, count: levels.length, name } }),
  };
}
