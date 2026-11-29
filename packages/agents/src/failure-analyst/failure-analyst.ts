import {
  FAILURE_QUALIFICATIONS,
  MAX_READING_SOURCES,
  READING_SOURCE_KINDS,
  failureReadingOf,
  type ExecutionReading,
  type FailureReading,
  type TerminalEvent,
  type ToolDefinition,
} from "@open-qa-stack/domain";
import type { AgentTask } from "../common/agent-task.ts";
import { ANALYST_INSTRUCTIONS, ANALYST_VALUES, READINGS_TOOL, analysisRequest, type FailedTest } from "./analyst-prompt.ts";

/** Runs the session of the analyst, and gives how it ended. */
export type AnalystSession = (task: Pick<AgentTask, "agent" | "instructions" | "values" | "tools" | "request" | "reminder">) => Promise<TerminalEvent>;

/** What names a failed test in what the analyst gives. */
const keyOf = ({ path, title }: { readonly path: string; readonly title: string }): string => JSON.stringify([path, title]);

/**
 * The agent that reads the tests that failed in an execution, and says for each what most likely made it fail.
 *
 * @remarks
 * The analysis runs in one session, with its own instructions and `give_readings` as its only tool: it is given each
 * failed test with where and why it failed, what came of it before and the text of its file. Each reading is held to
 * the rules of the domain — a qualification it knows, a confidence from 0 to 1, a source at least —; one refused is told
 * with why, and the analyst is reminded of the tests it has not read until the session ends. A test left without a
 * reading is given why: the last refusal of its reading, how the session ended, or that none was given. The readings
 * change nothing of the verdicts.
 */
export class FailureAnalyst {
  private readonly run: AnalystSession;

  /** @param run - Runs the session of the analysis, under the limits of its caller. */
  public constructor(run: AnalystSession) {
    this.run = run;
  }

  /**
   * Reads the failed tests of an execution.
   *
   * @param environment - The environment the tests ran against, when the execution tells it.
   * @param tests - The failed tests, in the order of the report.
   * @returns What was read of each, or why nothing was, in their order.
   */
  public async read(environment: string | undefined, tests: readonly FailedTest[]): Promise<ExecutionReading[]> {
    const readings = new Map<string, FailureReading>();
    const refusals = new Map<string, string>();
    const unread = () => tests.filter((test) => !readings.has(keyOf(test)));
    const tool: ToolDefinition = {
      name: READINGS_TOOL,
      description: "Gives the readings of the failed tests: for each, its path and its title, a qualification, a confidence, its sources and why.",
      parameters: {
        type: "object",
        properties: {
          readings: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                title: { type: "string" },
                qualification: { enum: FAILURE_QUALIFICATIONS },
                confidence: { type: "number", minimum: 0, maximum: 1 },
                sources: {
                  type: "array",
                  minItems: 1,
                  maxItems: MAX_READING_SOURCES,
                  items: {
                    type: "object",
                    properties: { kind: { enum: READING_SOURCE_KINDS }, reference: { type: "string", minLength: 1 } },
                    required: ["kind", "reference"],
                    additionalProperties: false,
                  },
                },
                text: { type: "string", minLength: 1, description: "Why, in a few sentences." },
                cause: {
                  type: "string",
                  minLength: 1,
                  description: "The cause it shares with other failed tests, in a few words; left out when it shares none.",
                },
              },
              required: ["path", "title", "qualification", "confidence", "sources", "text"],
              additionalProperties: false,
            },
          },
        },
        required: ["readings"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const told: string[] = [];
        for (const given of (args as { readings: Record<string, unknown>[] }).readings) {
          const key = keyOf({ path: String(given["path"]), title: String(given["title"]) });
          if (!tests.some((test) => keyOf(test) === key)) {
            told.push(
              `${String(given["path"])} › ${String(given["title"])} is no failed test of the run: name each by its path and its title as the request gives them.`,
            );
            continue;
          }
          const { path: _path, title: _title, ...rest } = given;
          const reading = failureReadingOf(rest);
          if (typeof reading === "string") {
            refusals.set(key, reading);
            told.push(`${String(given["path"])} › ${String(given["title"])}: refused. ${reading}`);
          } else readings.set(key, reading);
        }
        const left = unread();
        const next =
          left.length === 0
            ? "Every failed test is read. Answer with one word; call no more tools."
            : `Still to read: ${left.map((test) => `${test.path} › ${test.title}`).join("; ")}.`;
        return [...told, next].join("\n");
      },
    };
    const last = await this.run({
      agent: "failure-analyst",
      instructions: ANALYST_INSTRUCTIONS,
      values: ANALYST_VALUES,
      tools: [tool],
      request: analysisRequest(environment, tests),
      reminder: () => {
        const left = unread();
        return left.length === 0
          ? undefined
          : `Call ${READINGS_TOOL} now with the readings of ${left.map((test) => `${test.path} › ${test.title}`).join("; ")}.`;
      },
    });
    const ended =
      last.type === "error"
        ? `The analysis failed: ${last.error.message}`
        : last.type === "stopped"
          ? `The analysis reached its ${last.reason.limit} limit.`
          : "The analyst gave no reading of this test.";
    return tests.map(({ path, title, project }) => {
      const key = keyOf({ path, title });
      const reading = readings.get(key);
      const refused = refusals.get(key);
      return { path, title, project, reading: reading ?? { unavailable: refused === undefined ? ended : `Its reading was refused: ${refused}` } };
    });
  }
}
