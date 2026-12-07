import type { ToolDefinition } from "@open-qa-stack/domain";
import type { ToolCall } from "./screen-watch.ts";

/** The name of the tool that does again the steps of a scenario planned before. */
export const REPLAY_TOOL = "replay_steps";
/** Most scenarios the description of the tool names, the last planned first. */
const MAX_LISTED = 40;

/** A step of a scenario planned before, with the calls of the tools that did it. */
export interface KnownStep {
  /** What the user does, in one sentence. */
  readonly action: string;
  /** The calls that did it, in order. */
  readonly calls: readonly ToolCall[];
}

/** A scenario planned before, by the calls of the tools its steps cite. */
export interface KnownRoute {
  /** Its slug in the plan of its pass. */
  readonly id: string;
  readonly title: string;
  readonly steps: readonly KnownStep[];
}

/** A scenario as a plan cites the actions of its steps, by their number. */
interface CitingScenario {
  readonly id: string;
  readonly title: string;
  readonly steps: readonly { readonly action: string; readonly actions: readonly number[] }[];
}

/** What a replayed step did again, by the numbers its calls took. */
interface ReplayedStep {
  readonly step: number;
  readonly action: string;
  readonly actions: readonly number[];
}

/**
 * The scenarios the plans of a design accepted, each step with the calls of the tools that did it, so that a later
 * session reaches what they reach without its agent doing each action again.
 *
 * @remarks
 * One is shared by every pass and round of a design. A step is kept as the calls the agent made, never as what the
 * screens showed then: the data change between two passes, so a replay makes the calls again now, through the tools of
 * the session, which number them and watch the screens as they do every action of the agent. A plan cites those numbers.
 * A scenario is offered to a session that has the tool of each of its calls.
 */
export class KnownRoutes {
  readonly #routes = new Map<string, KnownRoute>();

  /**
   * Keeps the scenarios of an accepted plan; a scenario of the same slug planned before is replaced.
   *
   * @param scenarios - The scenarios, as the agent submitted them.
   * @param call - The call that did an action, by its number in the session that planned them; `undefined` when none did.
   */
  public keep(scenarios: readonly CitingScenario[], call: (number: number) => ToolCall | undefined): void {
    for (const { id, title, steps } of scenarios) {
      const known = steps.map(({ action, actions }) => ({ action, calls: actions.map(call) }));
      // A step without an action does nothing on a screen; a scenario one of whose actions is unknown cannot be done again.
      if (known.some((step) => step.calls.some((done) => done === undefined)) || known.every((step) => step.calls.length === 0)) continue;
      this.#routes.delete(id);
      this.#routes.set(id, { id, title, steps: known as KnownStep[] });
    }
  }

  /**
   * The tool that does again the steps of a known scenario with the tools of a session.
   *
   * @param tools - The tools of the session, watched: a replayed call goes through them.
   * @returns The tool; `undefined` when no scenario known can be done with them.
   */
  public tool(tools: readonly ToolDefinition[]): ToolDefinition | undefined {
    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    const routes = [...this.#routes.values()].filter((route) => route.steps.every((step) => step.calls.every((done) => byName.has(done.tool))));
    if (routes.length === 0) return undefined;
    const listed = routes.slice(-MAX_LISTED).reverse();
    return {
      name: REPLAY_TOOL,
      description: [
        "Does again the steps of a scenario an earlier pass of this design planned, without you doing each action: the harness makes the calls its exploration made, in order, now, and numbers them as your own actions, which a plan cites.",
        "To reach where a journey starts, such as a page after signing in, replay a scenario that leads there rather than doing its actions one by one, then go on from there with the other tools. The data may have changed since: read what the last call returns.",
        "It stops at the first call that fails, and says which; do that step yourself.",
        `Scenarios known: ${listed.map((route) => `${route.id} (${route.steps.length} ${route.steps.length === 1 ? "step" : "steps"}: ${route.title})`).join("; ")}.`,
      ].join(" "),
      parameters: {
        type: "object",
        properties: {
          scenario: { type: "string", enum: listed.map((route) => route.id), description: "The slug of the scenario." },
          steps: { type: "integer", minimum: 1, description: "How many of its first steps to do again; all of them when left out." },
        },
        required: ["scenario"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const { scenario, steps } = args as { scenario: string; steps?: number };
        const route = this.#routes.get(scenario)!;
        return replay(route.steps.slice(0, steps ?? route.steps.length), byName);
      },
    };
  }
}

/** Makes again the calls of steps, in order, until one fails. */
async function replay(steps: readonly KnownStep[], tools: ReadonlyMap<string, ToolDefinition>): Promise<unknown> {
  const replayed: ReplayedStep[] = [];
  let last: unknown;
  for (const [at, { action, calls }] of steps.entries()) {
    const numbers: number[] = [];
    for (const [k, done] of calls.entries()) {
      const failure = await tools
        .get(done.tool)!
        .execute(done.args)
        .then((result) => {
          last = result;
          const { action: number, error } = (result ?? {}) as { action?: unknown; error?: unknown };
          if (typeof error === "string") return error;
          if (typeof number !== "number") return "it gave no action";
          numbers.push(number);
          return undefined;
        })
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
      if (failure !== undefined)
        return {
          replayed: [...replayed, ...(numbers.length === 0 ? [] : [{ step: at + 1, action, actions: numbers }])],
          stopped: `Step ${at + 1}, "${action}", stopped at its call ${k + 1} of ${done.tool}: ${failure}`,
        };
    }
    replayed.push({ step: at + 1, action, actions: numbers });
  }
  return { replayed, last };
}
