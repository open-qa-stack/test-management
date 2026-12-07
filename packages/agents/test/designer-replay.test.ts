import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { KnownRoutes } from "../src/designer/known-routes.ts";
import { design, DONE, replies, scenario, toolResult, valid } from "./designer-support.ts";

describe("the steps a design planned before", () => {
  it("are done again in one call by the agent that plans a later pass, which cites the actions they took", async () => {
    const routes = new KnownRoutes();
    // A first pass opens the orders and plans scenarios that cite it.
    await design(replies(valid(3)), { batch: { routes } });
    const replay = { id: "replay", name: "replay_steps", arguments: { scenario: "list-orders" } };
    const plan = { id: "plan", name: "propose_plan", arguments: { scenarios: [scenario("list-orders")] } };
    const { outcome, server } = await design(replies([[replay], [plan], DONE, ...valid(1)]), { plan: false, batch: { routes } });
    const told = JSON.parse(JSON.parse(toolResult(server, "replay")) as string) as { result: { replayed: unknown; last: { action: number } } };
    assert.deepEqual([told.result.replayed, told.result.last.action], [[{ step: 1, action: "Open the orders", actions: [1] }], 1]);
    assert.deepEqual(
      outcome.tests.map((test) => test.verdict),
      ["passed"],
    );
  });
});
