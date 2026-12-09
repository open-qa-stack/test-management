import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { KnownRoutes } from "../src/designer/known-routes.ts";
import { MadeRecords } from "../src/designer/made-records.ts";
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

  it("are checked against the records the run created, which its passes share", async () => {
    // The records of the run, counting the scenarios a plan asked them about.
    class Asked extends MadeRecords {
      public scenarios = 0;
      public override refusals(...scenario: Parameters<MadeRecords["refusals"]>) {
        this.scenarios += 1;
        return super.refusals(...scenario);
      }
    }
    const made = new Asked();
    await design(replies(valid(3)), { batch: { made } });
    assert.ok(made.scenarios > 0);
  });
});
