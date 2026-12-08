import type { ScenarioKind, ScenarioLevel, UncoveredRequest } from "@open-qa-stack/domain";
import type { SubmittedPlan, SubmittedScenario } from "./plan-proposal.ts";

/** The kinds a scenario of the screens may have. */
export const SCREEN_KINDS = ["functional", "visual", "accessibility", "other"] as const satisfies readonly ScenarioKind[];

/** The levels of the pyramid of tests a model writes in `kind` in place of a kind. */
export const LEVELS_AS_KIND = ["smoke", "business", "cross-application", "end-to-end"] as const satisfies readonly ScenarioLevel[];

/** What the agent is told of what the brief asks, written in a scenario. */
export const UNCOVERED_IN_SCENARIO =
  "Out of place in a scenario: what the brief asks that no scenario covers goes in uncovered, beside scenarios. The harness moves there what is given here.";

/** What the agent is told of the business rule, written in the operation. */
export const RULE_IN_OPERATION = "Out of place in operation: the business rule goes in rule, beside operation. The harness moves there what is given here.";

/** A scenario as a call gives it: what a model often writes out of its place is taken, and put where it goes. */
export interface GivenScenario extends Omit<SubmittedScenario, "kind" | "operation"> {
  /** Its kind, or the name of its level; none asked of a scenario of an API. */
  readonly kind?: ScenarioKind | ScenarioLevel;
  /** The operation a scenario of an API verifies, with the business rule when it was written there. */
  readonly operation?: { readonly method: string; readonly path: string; readonly rule?: string };
  /** What the brief asks and no scenario covers, when it was written in the scenario. */
  readonly uncovered?: readonly UncoveredRequest[];
}

/** A test plan as a call of `propose_plan` gives it. */
export interface GivenPlan extends Omit<SubmittedPlan, "scenarios"> {
  readonly scenarios: readonly GivenScenario[];
}

/**
 * The plan of a call, each thing in its place: what a model writes elsewhere, call after call, is moved rather than
 * refused, since the harness knows where it goes.
 *
 * @remarks
 * The kind of a scenario of an API is `api`, whatever the call says; the name of a level given as the kind of a scenario
 * of the screens is read as `functional`, the level being said in `level`. What a scenario says is `uncovered` is added
 * to what the plan says is. The business rule written in the `operation` of a scenario is its `rule`, unless it has one.
 *
 * @param given - The plan as the call gave it.
 * @param api - Whether the plan is of a pass of the API.
 * @returns The plan the gates check.
 */
export function inPlace(given: GivenPlan, api: boolean): SubmittedPlan {
  const kinds: readonly string[] = SCREEN_KINDS;
  const scenarios = given.scenarios.map((scenario): SubmittedScenario => {
    const { uncovered: _moved, kind, operation, ...rest } = scenario;
    const { rule, ...named } = operation ?? {};
    return {
      ...rest,
      kind: api ? "api" : kinds.includes(kind!) ? (kind as ScenarioKind) : "functional",
      ...(operation === undefined ? {} : { operation: named as { method: string; path: string } }),
      ...(rest.rule === undefined && rule !== undefined ? { rule } : {}),
    };
  });
  const moved = given.scenarios.flatMap((scenario) => scenario.uncovered ?? []);
  return { ...given, scenarios, ...(moved.length === 0 ? {} : { uncovered: [...(given.uncovered ?? []), ...moved] }) };
}
