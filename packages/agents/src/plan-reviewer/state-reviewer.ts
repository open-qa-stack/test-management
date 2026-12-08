import { FinalToolResult, type ToolDefinition } from "@open-qa-stack/domain";
import type { JudgedState, StateItem, StateJudge } from "../designer/state-bound.ts";
import { MAX_REASON_LENGTH, type ReviewSession } from "./plan-reviewer.ts";
import { STATE_REVIEWER_INSTRUCTIONS, STATE_REVIEWER_VALUES, STATE_TOOL, stateRequest } from "./state-reviewer-prompt.ts";

/**
 * The reviewer of a plan, asked whether a scenario needs an expected result that holds only in the state of the data.
 *
 * @remarks
 * Each review runs in a session of its own, with `report_state` as its only tool, and sees the results and their
 * scenarios as the harness describes them. An entry whose key the request did not give is left out, each reason on one
 * line. The report ends the session. A review whose session fails, reaches a limit or ends without a report throws.
 */
export class StateReviewer implements StateJudge {
  private readonly run: ReviewSession;

  /** @param run - Runs the session of a review, under the limits and with the trace of its caller. */
  public constructor(run: ReviewSession) {
    this.run = run;
  }

  /** {@inheritDoc StateJudge.judge} */
  public async judge(items: readonly StateItem[]): Promise<readonly JudgedState[]> {
    const keys = new Set(items.map((item) => item.key));
    let reported: JudgedState[] | undefined;
    const tool: ToolDefinition = {
      name: STATE_TOOL,
      description: "Reports, for each result, whether its scenario needs it and why.",
      parameters: {
        type: "object",
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              properties: {
                key: { type: "string", description: "The key of the result." },
                needed: { type: "boolean", description: "Whether the scenario needs it: its rule is that very position or count." },
                reason: { type: "string", description: "Why, in one sentence." },
              },
              required: ["key", "needed", "reason"],
            },
          },
        },
        required: ["results"],
      },
      execute: async (args) => {
        reported = judgedOf(args).filter((judged) => keys.has(judged.key));
        return new FinalToolResult("Recorded.");
      },
    };
    const reminder = () => (reported === undefined ? `Call ${STATE_TOOL} now, with each key.` : undefined);
    const last = await this.run({
      agent: "plan-reviewer",
      instructions: STATE_REVIEWER_INSTRUCTIONS,
      values: STATE_REVIEWER_VALUES,
      tools: [tool],
      request: stateRequest(items),
      reminder,
    });
    if (reported !== undefined) return reported;
    if (last.type === "error") throw new Error(last.error.message);
    throw new Error(last.type === "stopped" ? `the review reached its ${last.reason.limit} limit.` : "the review ended without a report.");
  }
}

/** The results a call reports: its entries that give a key, a verdict and a reason, each reason on one line and cut to `MAX_REASON_LENGTH`. */
function judgedOf(args: unknown): JudgedState[] {
  const given = (args as { results?: unknown } | null)?.results;
  const entries = Array.isArray(given) ? (given as readonly (Partial<Record<keyof JudgedState, unknown>> | null)[]) : [];
  return entries.flatMap((entry) => {
    const { key, needed, reason } = entry ?? {};
    if (typeof key !== "string" || typeof needed !== "boolean" || typeof reason !== "string") return [];
    return [{ key, needed, reason: reason.replace(/\s+/g, " ").trim().slice(0, MAX_REASON_LENGTH) }];
  });
}
