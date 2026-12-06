import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";
import type { StateItem } from "../designer/state-bound.ts";

/** Name of the tool the reviewer of a plan reports what it judged of results bound to the state of the data. */
export const STATE_TOOL = "report_state";

/** The prompt of the agent that judges whether a scenario needs an expected result bound to the state of the data. */
export const STATE_REVIEWER_PROMPT = {
  template: `You review expected results of a test plan, written by another agent. You write no scenario and no test.

Each result holds only in the state the data were in when the agent explored: a position in a list of records, or a count of what a list holds. Other tests and other runs add to a list and take from it, so the test that expects it fails at a later run, though the application did nothing wrong. The harness warned the agent, which confirmed each.

A scenario needs such a result when its rule is that very position or count: the order a list is sorted in, a page that holds as many rows as it says, a record the scenario created itself and finds where it must be. It does not need it when the position or the count only stands for what it verifies: a record that is there, the values of a record, a list that answers. Then the test should expect the record by what identifies it, or one the scenario created.

When in doubt, the scenario needs it: a result refused is a test rewritten.

Call {{report_tool}} once: for each result, whether the scenario needs it and why, in one sentence. Then answer with one word.`,
  variables: ["report_tool"],
} as const satisfies PromptTemplate;

/** What each variable of the prompt of the reviewer of results bound to the state stands for. */
export const STATE_REVIEWER_VALUES: PromptValues<typeof STATE_REVIEWER_PROMPT> = { report_tool: STATE_TOOL };

/** System instructions of the agent that judges results bound to the state of the data. */
export const STATE_REVIEWER_INSTRUCTIONS = promptOf(STATE_REVIEWER_PROMPT, STATE_REVIEWER_VALUES);

/**
 * Writes the request of a review: each result under its key, with the scenario that expects it.
 *
 * @param items - The results to judge.
 * @returns The message that starts the session of the review.
 */
export function stateRequest(items: readonly StateItem[]): string {
  return [...items.map((item) => `### ${item.key}\n${item.what}.\nThe scenario:\n${item.scenario}`), `Next: call ${STATE_TOOL} with each key.`].join("\n\n");
}
