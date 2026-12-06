import type { ScreenWatch } from "./screen-watch.ts";

/** The code of the check that asks about an expected result that holds only in the state the data were in. */
export const PLAN_STATE = "PLAN-STATE";

/**
 * A text that counts what a list holds: a pager such as `1 - 10 of 42`, or a count such as `3 results`.
 *
 * @remarks
 * Other tests and other runs add to a list, and take from it: what it counts is not what the next run finds.
 */
const COUNTING = /\b\d+\s*[-–]\s*\d+\s+(?:of|sur|de)\s+\d+\b|^\s*\d+\s+(?:results?|items?|records?|rows?|entries|résultats?|éléments?|lignes?)\b/i;
/** The key of an identifier, such as `id` or `customerId`: an object that holds one is a record. */
const IDENTIFIER = /^(?:id|.+Id)$/;

/** An expected result of a plan that holds only in the state the data were in when the agent explored. */
export interface StateBoundResult {
  /** What names it among the others, the same from one call of the plan to the next. */
  readonly key: string;
  /** The scenario that expects it. */
  readonly scenario: string;
  /** Where the plan expects it, and what. */
  readonly what: string;
}

/** A scenario, as far as what it expects goes. */
interface ExpectingScenario {
  readonly id: string;
  readonly steps: readonly {
    readonly actions: readonly number[];
    readonly expects: readonly {
      readonly shows: readonly string[];
      readonly values?: readonly { readonly path: string; readonly value: unknown }[];
    }[];
  }[];
}

/**
 * The expected results of a scenario that hold only in the state the data were in: a text that counts what a list
 * holds, and a value of a body taken at a position in a list of records, which other tests and runs change.
 *
 * @param scenario - The scenario.
 * @param watch - What the agent did, with what each call of an API answered.
 * @returns Each such result, in the order of the plan.
 */
export function stateBoundResults(scenario: ExpectingScenario, watch: ScreenWatch): StateBoundResult[] {
  return scenario.steps.flatMap((step, at) => {
    const last = step.actions.map((number) => watch.action(number)?.answer).findLast((answer) => answer !== undefined);
    return step.expects.flatMap((expect, k) => {
      const where = `scenario ${scenario.id}, expect ${at + 1}.${k + 1}`;
      const texts = expect.shows
        .filter((text) => COUNTING.test(text))
        .map((text) => ({ key: `${scenario.id}#text#${text}`, scenario: scenario.id, what: `${where} expects "${text}", which counts what a list holds` }));
      const values = (expect.values ?? [])
        .filter(({ path }) => last !== undefined && atPosition(last.body, path))
        .map(({ path, value }) => ({
          key: `${scenario.id}#value#${path}`,
          scenario: scenario.id,
          what: `${where} expects ${JSON.stringify(value)} at ${path}, a position in a list of records`,
        }));
      return [...texts, ...values];
    });
  });
}

/** Whether a path of a body goes through a position in an array of records: objects that hold an identifier. */
function atPosition(body: unknown, path: string): boolean {
  let value = body;
  for (const part of path.split(".")) {
    if (typeof value !== "object" || value === null) return false;
    if (Array.isArray(value) && /^\d+$/.test(part) && value.some(isRecord)) return true;
    value = (value as Record<string, unknown>)[part];
  }
  return false;
}

/** Whether a value is a record: an object that holds an identifier. */
function isRecord(value: unknown): boolean {
  return typeof value === "object" && value !== null && Object.keys(value).some((key) => IDENTIFIER.test(key));
}

/** An expected result that holds only in the state of the data, as a judge reads it. */
export interface StateItem {
  /** What names it, as `StateBoundResult.key`. */
  readonly key: string;
  /** What the scenario does and verifies. */
  readonly scenario: string;
  /** Where the plan expects it, and what. */
  readonly what: string;
}

/** What a judge said of an expected result that holds only in the state of the data. */
export interface JudgedState {
  /** What names it, as `StateItem.key`. */
  readonly key: string;
  /** Whether the scenario needs it: its rule is that very position or count, such as the order a list is sorted in. */
  readonly needed: boolean;
  /** Why, in a sentence. */
  readonly reason: string;
}

/**
 * Tells whether a scenario needs an expected result that holds only in the state of the data, once the agent that
 * plans confirmed it.
 *
 * @remarks
 * The harness warns the agent of such a result and lets it confirm: a test may need it. A model asked by the harness,
 * outside the session of the agent that plans, then judges whether the scenario does: what it does not need is refused.
 * The harness goes on without it when it fails.
 */
export interface StateJudge {
  /**
   * Judges each result.
   *
   * @param items - The results confirmed by the agent.
   * @returns What it said of each it judged.
   * @throws Error when the judge could not answer.
   */
  judge(items: readonly StateItem[]): Promise<readonly JudgedState[]>;
}
