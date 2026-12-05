import type { AgentEvent, AgentRuntime, RepositoryTest, ResolvedConfig, StopReason, TestLevel, ToolDefinition } from "@open-qa-stack/domain";
import { runAgentTask, taskEnd, taskLimits } from "../common/agent-task.ts";
import type { Inbox } from "../common/inbox.ts";
import { usageOf } from "../common/model-usage.ts";
import { PersonDelivery } from "../common/person-delivery.ts";
import { runTrace, type RunTraceOptions } from "../common/run-trace.ts";
import { TracedPhases } from "../common/traced-phases.ts";
import { DESIGN_TOOL, FIND_TESTS_TOOL, READ_TEST_TOOL, RECEPTIONIST_INSTRUCTIONS, RECEPTIONIST_VALUES, receptionRequest } from "./receptionist-prompt.ts";

/** The most tests `find_tests` lists at once: past them, the count alone, and the search is to be narrowed. */
export const MAX_FOUND_TESTS = 40;

/** The longest text of a test the receptionist reads, in characters: past it, the start of the file. */
export const MAX_READ_TEXT = 20_000;

/** Where the receptionist reads the tests of the repository, as the instance keeps them. */
export interface ReceptionCatalog {
  /** The tests of the repository. */
  tests(): Promise<readonly RepositoryTest[]>;
  /** The text of the file of a test, by its path; `undefined` when the repository holds no such file. */
  source(path: string): Promise<string | undefined>;
}

/** What the receptionist needs. */
export interface ReceptionistOptions extends RunTraceOptions {
  readonly config: ResolvedConfig;
  /** The environment the run targets, which names its trace. */
  readonly environment: string;
  readonly runtime: AgentRuntime;
  /** What the person asks, with what the turns before did when there were some. */
  readonly brief: string;
  /** The levels of the pyramid the design may be asked for, from its base. */
  readonly levels: readonly TestLevel[];
  readonly catalog: ReceptionCatalog;
  /** The inbox of the run: the person speaks to the receptionist while it reads. */
  readonly inbox?: Inbox;
  /** The clock; the system clock by default. */
  readonly now?: () => Date;
}

/**
 * What the reception came to: the receptionist answered what was asked, or has tests designed at the levels it
 * chose, or it stopped without either, on an error of its session or a limit.
 */
export type Reception =
  | { readonly kind: "answered" }
  | { readonly kind: "design"; readonly levels: readonly TestLevel[] }
  | { readonly kind: "failed"; readonly reason: string; readonly stoppedBy?: StopReason["limit"] };

/** Whether a text holds each of the words of a search, whatever their case. */
function holds(text: string, words: readonly string[]): boolean {
  const lowered = text.toLowerCase();
  return words.every((word) => lowered.includes(word));
}

/** A test as `find_tests` lists it: its path and its title, then its tags and its steps. */
function lineOf(test: RepositoryTest): string {
  const tags = [
    test.level === undefined ? [] : [`level ${test.level}`],
    test.domain === undefined ? [] : [`domain ${test.domain}`],
    test.feature === undefined ? [] : [`feature ${test.feature}`],
    test.applications.length === 0 ? [] : [`applications ${test.applications.join(", ")}`],
  ].flat();
  const steps = test.steps.length === 0 ? "" : `; steps: ${test.steps.join(" / ")}`;
  return `- ${test.path} › ${test.title} (${tags.length === 0 ? "no tag" : tags.join("; ")})${steps}`;
}

/**
 * The agent that reads what a session asks first: it answers a question itself, from the tests the instance keeps,
 * or has the tests asked for designed, at the levels it chooses.
 *
 * @remarks
 * Its session is the `reception` phase of a trace of its own. It finds the tests with `find_tests` — by words of
 * their path, their title, their steps or their tags, by application, level or domain —, reads the file of one with
 * `read_test`, and changes nothing. It has tests designed by calling `design_tests` with their levels, among those
 * the design may be asked for; the last call holds. A session that ends without that call answered: what the
 * receptionist said is the answer, which the thread of the session shows. The person speaks to it while it reads.
 */
export class Receptionist {
  private readonly options: ReceptionistOptions;

  /** @param options - What the receptionist needs. */
  public constructor(options: ReceptionistOptions) {
    this.options = options;
  }

  /**
   * Reads what was asked, and answers it or has tests designed.
   *
   * @returns What the reception came to.
   */
  public async run(): Promise<Reception> {
    const { config, environment, runtime, brief, levels, catalog, inbox } = this.options;
    const now = this.options.now ?? (() => new Date());
    const tests = await catalog.tests();
    let chosen: readonly TestLevel[] | undefined;
    const find: ToolDefinition = {
      name: FIND_TESTS_TOOL,
      description: `Finds the tests of the repository: those whose path, title, steps and tags hold every word of \`text\`, whatever their case, kept to an application, a level or a domain when one is given. Lists ${MAX_FOUND_TESTS} at most.`,
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Words the test holds; every test when left out." },
          application: { type: "string" },
          level: { type: "string" },
          domain: { type: "string" },
        },
        additionalProperties: false,
      },
      execute: async (args) => {
        const { text = "", application, level, domain } = args as { text?: string; application?: string; level?: string; domain?: string };
        const words = text.toLowerCase().split(/\s+/).filter(Boolean);
        const found = tests.filter(
          (test) =>
            (application === undefined || test.applications.includes(application)) &&
            (level === undefined || test.level === level) &&
            (domain === undefined || test.domain === domain) &&
            holds([test.path, test.title, ...test.steps, ...test.tags].join("\n"), words),
        );
        if (found.length === 0) return "No test of the repository matches.";
        const listed = found.slice(0, MAX_FOUND_TESTS).map(lineOf);
        const more = found.length > MAX_FOUND_TESTS ? `\nThe first ${MAX_FOUND_TESTS} are listed: narrow the search to see the others.` : "";
        return `${found.length} ${found.length === 1 ? "test matches" : "tests match"}:\n${listed.join("\n")}${more}`;
      },
    };
    const read: ToolDefinition = {
      name: READ_TEST_TOOL,
      description: "Reads the file of a test, by the path find_tests gives it.",
      parameters: { type: "object", properties: { path: { type: "string", minLength: 1 } }, required: ["path"], additionalProperties: false },
      execute: async (args) => {
        const { path } = args as { path: string };
        const text = await catalog.source(path);
        if (text === undefined) return `The repository holds no test at ${path}: name a file as find_tests gives it.`;
        return text.length > MAX_READ_TEXT ? `${text.slice(0, MAX_READ_TEXT)}\n… (the rest of the file is left out)` : text;
      },
    };
    const design: ToolDefinition = {
      name: DESIGN_TOOL,
      description: "Has the agents design the tests the person asks for, at the levels of the pyramid they belong to.",
      parameters: {
        type: "object",
        properties: { levels: { type: "array", minItems: 1, uniqueItems: true, items: { enum: [...levels] } } },
        required: ["levels"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const asked = (args as { levels: TestLevel[] }).levels;
        // The design keeps the order of the pyramid, whatever the order they were named in.
        chosen = levels.filter((level) => asked.includes(level));
        return `The agents design the tests at the levels ${chosen.join(", ")} once you end your turn: say in one sentence what they will design, and call no more tools.`;
      },
    };
    const trace = runTrace(this.options, `reception-${environment}`, now);
    const phases = new TracedPhases(trace, "reception");
    phases.start("reception");
    const events: AgentEvent[] = [];
    const person =
      inbox === undefined
        ? {}
        : { person: new PersonDelivery(inbox, ({ number, text }) => trace.harness("reception", { type: "person", message: number, text })) };
    try {
      await runAgentTask(
        runtime,
        {
          agent: "receptionist",
          instructions: RECEPTIONIST_INSTRUCTIONS,
          values: RECEPTIONIST_VALUES,
          tools: [find, read, design],
          request: receptionRequest(brief, levels, tests.length),
          reminder: () => undefined,
          events,
          sent: (text) => trace.harness("reception", { type: "message", text }),
          received: (event) => trace.agent("reception", event),
          ...person,
        },
        taskLimits(config),
      );
      const { last, counters } = taskEnd(events);
      trace.harness("reception", { type: "usage", ...usageOf(counters) });
      phases.end(last.type === "end" ? "done" : last.type === "stopped" ? "truncated" : "failed");
      if (last.type === "error") return { kind: "failed", reason: `The session of the receptionist failed: ${last.error.message}` };
      if (last.type === "stopped") return { kind: "failed", reason: `The receptionist reached its ${last.reason.limit} limit.`, stoppedBy: last.reason.limit };
      return chosen === undefined ? { kind: "answered" } : { kind: "design", levels: chosen };
    } finally {
      phases.close();
    }
  }
}
