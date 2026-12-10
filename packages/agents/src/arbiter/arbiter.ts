import { FinalToolResult, type TerminalEvent, type ToolDefinition } from "@open-qa-stack/domain";
import type { AgentTask } from "../common/agent-task.ts";
import { ANSWER_TOOL, ARBITER_INSTRUCTIONS, ARBITER_VALUES, arbiterRequest, type AskedQuestion } from "./arbiter-prompt.ts";

/** Longest answer of the arbiter, in characters. */
export const MAX_ANSWER_LENGTH = 1000;

/** Runs the session of one answer, and gives how it ended. */
export type ArbiterSession = (task: Pick<AgentTask, "agent" | "instructions" | "values" | "tools" | "request" | "reminder">) => Promise<TerminalEvent>;

/**
 * The agent that answers the questions of the other agents in place of the person, when no person answers.
 *
 * @remarks
 * Each answer runs in a session of its own, with its own instructions and `give_answer` as its only tool: it sees the
 * question as the agent asked it, with what the person asked of the work and what the agent works on, and nothing else.
 * It decides, or sends the agent to look where the answer is. An answer is kept on one line, cut to
 * `MAX_ANSWER_LENGTH`. A session that fails, reaches a limit or ends without an answer throws.
 */
export class Arbiter {
  private readonly run: ArbiterSession;

  /** @param run - Runs the session of an answer, under the limits and with the trace of its caller. */
  public constructor(run: ArbiterSession) {
    this.run = run;
  }

  /**
   * Answers a question.
   *
   * @param asked - The question, and what goes with it.
   * @returns The answer.
   * @throws Error when the session gives none.
   */
  public async answer(asked: AskedQuestion): Promise<string> {
    let answer: string | undefined;
    const tool: ToolDefinition = {
      name: ANSWER_TOOL,
      description: "Gives your answer to the question of the agent: a decision and why, or where to look to settle it.",
      parameters: {
        type: "object",
        properties: { answer: { type: "string", minLength: 1, description: "The answer, in a sentence or two." } },
        required: ["answer"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const given = String((args as { answer: string }).answer)
          .replace(/\s+/g, " ")
          .trim();
        answer = given.length <= MAX_ANSWER_LENGTH ? given : `${given.slice(0, MAX_ANSWER_LENGTH - 1)}…`;
        return new FinalToolResult("Recorded.");
      },
    };
    const last = await this.run({
      agent: "arbiter",
      instructions: ARBITER_INSTRUCTIONS,
      values: ARBITER_VALUES,
      tools: [tool],
      request: arbiterRequest(asked),
      reminder: () => (answer === undefined ? `Call ${ANSWER_TOOL} now with your answer.` : undefined),
    });
    if (answer !== undefined) return answer;
    if (last.type === "error") throw new Error(last.error.message);
    throw new Error(last.type === "stopped" ? `the arbiter reached its ${last.reason.limit} limit.` : "the arbiter ended without an answer.");
  }
}
