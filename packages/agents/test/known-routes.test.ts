import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ToolDefinition } from "@open-qa-stack/domain";
import { KnownRoutes, REPLAY_TOOL } from "../src/designer/known-routes.ts";
import type { ToolCall } from "../src/designer/screen-watch.ts";

/** The calls of a session that planned, by the number of their action. */
const CALLS = new Map<number, ToolCall>([
  [1, { tool: "shop_goto", args: { url: "/sign-in" } }],
  [2, { tool: "shop_fill", args: { value: "demo" } }],
  [3, { tool: "shop_click", args: { target: { role: "button", name: "Sign in" } } }],
  [4, { tool: "shop_goto", args: { url: "/orders" } }],
  [5, { tool: "shop_call_api", args: { method: "GET", path: "/orders" } }],
]);
const SIGN_IN = {
  id: "sign-in",
  title: "Sign in",
  steps: [
    { action: "Open the sign-in page", actions: [1] },
    { action: "Sign in as demo", actions: [2, 3] },
    { action: "Open the orders", actions: [4] },
  ],
};

/** Tools of a session that number the actions they do from 10, and say what each was given; the tool named in `failing` throws. */
function session(names: readonly string[], failing?: string, answer?: unknown) {
  const done: [string, unknown][] = [];
  let next = 10;
  const tools: ToolDefinition[] = names.map((name) => ({
    name,
    description: name,
    parameters: { type: "object" },
    execute: async (args) => {
      done.push([name, args]);
      if (name === failing) throw new Error("matches no element");
      return answer ?? { action: next++, page: `after ${name}` };
    },
  }));
  return { tools, done };
}

const known = (...scenarios: (typeof SIGN_IN)[]) => {
  const routes = new KnownRoutes();
  routes.keep(scenarios, (number) => CALLS.get(number));
  return routes;
};

describe("the routes a design knows", () => {
  it("do again, through the tools of a session, the calls of each step of a scenario planned before, and give the numbers they took", async () => {
    const { tools, done } = session(["shop_goto", "shop_fill", "shop_click"]);
    const replay = known(SIGN_IN).tool(tools)!;
    assert.equal(replay.name, REPLAY_TOOL);
    assert.ok(replay.description.endsWith("Scenarios known: sign-in (3 steps: Sign in)."));
    assert.deepEqual(await replay.execute({ scenario: "sign-in" }), {
      replayed: [
        { step: 1, action: "Open the sign-in page", actions: [10] },
        { step: 2, action: "Sign in as demo", actions: [11, 12] },
        { step: 3, action: "Open the orders", actions: [13] },
      ],
      last: { action: 13, page: "after shop_goto" },
    });
    assert.deepEqual(
      done,
      [1, 2, 3, 4].map((number) => [CALLS.get(number)!.tool, CALLS.get(number)!.args]),
    );
  });

  it("do again the first steps alone when asked how many", async () => {
    const { tools, done } = session(["shop_goto", "shop_fill", "shop_click"]);
    const replayed = (await known(SIGN_IN).tool(tools)!.execute({ scenario: "sign-in", steps: 2 })) as { replayed: unknown[] };
    assert.deepEqual([replayed.replayed.length, done.length], [2, 3]);
  });

  it("stop at the first call that fails, with the steps done and the actions of the step it stopped in", async () => {
    const thrown = session(["shop_goto", "shop_fill", "shop_click"], "shop_click");
    assert.deepEqual(await known(SIGN_IN).tool(thrown.tools)!.execute({ scenario: "sign-in" }), {
      replayed: [
        { step: 1, action: "Open the sign-in page", actions: [10] },
        { step: 2, action: "Sign in as demo", actions: [11] },
      ],
      stopped: 'Step 2, "Sign in as demo", stopped at its call 2 of shop_click: matches no element',
    });
    // A tool that answers an error, or no action, fails as one that throws.
    const refused = session(["shop_goto", "shop_fill", "shop_click"], undefined, { error: "The page is gone." });
    assert.deepEqual(await known(SIGN_IN).tool(refused.tools)!.execute({ scenario: "sign-in" }), {
      replayed: [],
      stopped: 'Step 1, "Open the sign-in page", stopped at its call 1 of shop_goto: The page is gone.',
    });
    const silent = session(["shop_goto", "shop_fill", "shop_click"], undefined, { page: "…" });
    assert.match(((await known(SIGN_IN).tool(silent.tools)!.execute({ scenario: "sign-in" })) as { stopped: string }).stopped, /it gave no action$/);
    const thrownText = session(["shop_goto"], undefined, undefined);
    thrownText.tools[0] = { ...thrownText.tools[0]!, execute: () => Promise.reject("closed") };
    const opening = { id: "open", title: "Open", steps: [{ action: "Open the sign-in page", actions: [1] }] };
    assert.match(((await known(opening).tool(thrownText.tools)!.execute({ scenario: "open" })) as { stopped: string }).stopped, /: closed$/);
    thrownText.tools[0] = { ...thrownText.tools[0]!, execute: () => Promise.resolve(undefined) };
    assert.match(((await known(opening).tool(thrownText.tools)!.execute({ scenario: "open" })) as { stopped: string }).stopped, /it gave no action$/);
  });

  it("offer to a session only the scenarios whose every call it has the tool of, the last planned first", () => {
    const orders = { id: "orders", title: "Read the orders", steps: [{ action: "Read the orders", actions: [5] }] };
    const routes = known(SIGN_IN, orders);
    assert.equal(routes.tool(session(["shop_goto"]).tools), undefined);
    const api = routes.tool(session(["shop_call_api"]).tools)!;
    assert.deepEqual((api.parameters as { properties: { scenario: { enum: string[] } } }).properties.scenario.enum, ["orders"]);
    const both = routes.tool(session(["shop_goto", "shop_fill", "shop_click", "shop_call_api"]).tools)!;
    assert.deepEqual((both.parameters as { properties: { scenario: { enum: string[] } } }).properties.scenario.enum, ["orders", "sign-in"]);
    assert.ok(both.description.endsWith("Scenarios known: orders (1 step: Read the orders); sign-in (3 steps: Sign in)."));
  });

  it("keep the last scenario of a slug, and none that cites an action no call did or that does nothing", () => {
    const routes = known(SIGN_IN);
    routes.keep(
      [
        { id: "sign-in", title: "Sign in again", steps: [{ action: "Open the sign-in page", actions: [1] }] },
        { id: "unknown", title: "Unknown", steps: [{ action: "Open", actions: [9] }] },
        { id: "nothing", title: "Nothing", steps: [{ action: "Look", actions: [] }] },
      ],
      (number) => CALLS.get(number),
    );
    const replay = routes.tool(session(["shop_goto", "shop_fill", "shop_click"]).tools)!;
    assert.ok(replay.description.endsWith("Scenarios known: sign-in (1 step: Sign in again)."));
    assert.equal(new KnownRoutes().tool(session(["shop_goto"]).tools), undefined);
  });
});
