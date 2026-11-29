import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";

/** Name of the tool the arbiter answers with. */
export const ANSWER_TOOL = "give_answer";

/** The prompt of the agent that answers the questions of the other agents when no person does, with the tool it answers with. */
export const ARBITER_PROMPT = {
  template: `You answer a question another agent asks while it designs tests, in place of the person who asked for the work. You write no test and you act on no application.

Answer as a demanding tester would:
- When the request of the person, or what the agent tells, settles the question, decide, in a sentence or two, and say why.
- When the agent asks before it looked, send it to look: name what it should read or try — the screen, the specification, the contract, the data — and what would settle the question. Never guess a value, a rule or a text the application shows.
- When both choices hold, pick the one a test can verify, and that keeps the test independent of the others.

Call {{answer_tool}} once with your answer, then answer with one word.`,
  variables: ["answer_tool"],
} as const satisfies PromptTemplate;

/** What each variable of the prompt of the arbiter stands for. */
export const ARBITER_VALUES: PromptValues<typeof ARBITER_PROMPT> = { answer_tool: ANSWER_TOOL };

/** System instructions of the arbiter. */
export const ARBITER_INSTRUCTIONS = promptOf(ARBITER_PROMPT, ARBITER_VALUES);

/** A question one agent asks, with what the arbiter needs to answer it. */
export interface AskedQuestion {
  /** The agent that asks, such as `planner` or `writer`. */
  readonly role: string;
  /** What it asks. */
  readonly question: string;
  /** The answers it proposes, when it proposes some. */
  readonly choices?: readonly string[];
  /** What the person asked of the work, when they asked something. */
  readonly brief?: string;
  /** What the agent works on, such as the scenario it writes the test of. */
  readonly context?: string;
}

/**
 * Writes the request that starts the session of the arbiter: what the person asked, what the agent works on, then its question.
 *
 * @param asked - The question, and what goes with it.
 * @returns The message to send to the arbiter.
 */
export function arbiterRequest({ role, question, choices, brief, context }: AskedQuestion): string {
  return [
    `What the person asked of the work:\n${brief ?? "Nothing in particular: test what the knowledge base holds."}`,
    ...(context === undefined ? [] : [`What the ${role} works on:\n${context}`]),
    `The ${role} asks:\n${question}`,
    ...(choices === undefined || choices.length === 0 ? [] : [`The answers it proposes:\n${choices.map((choice) => `- ${choice}`).join("\n")}`]),
    `Next: call ${ANSWER_TOOL} with your answer.`,
  ].join("\n\n");
}
