import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { answer, toolCalls, type ScriptedServer } from "@open-qa-stack/testing";
import type { CleanupTrial } from "@open-qa-stack/tools";
import type { CleanupDatabase } from "../src/designer/cleanup-trials.ts";
import { DB_URL, DONE, ENV, MODEL, OPEN, design, replies, run, scenario, spec, stateOf, messages } from "./designer-support.ts";

/** A plan of one scenario that places an order, which writes. */
const WRITES = { id: "plan", name: "propose_plan", arguments: { scenarios: [scenario("place-order", "other", { effect: "write" })] } };
const PLANNED = [{ body: toolCalls(MODEL, [OPEN]) }, { body: toolCalls(MODEL, [WRITES]) }, { body: answer(MODEL, "Done.") }];
const DELETE = "DELETE FROM orders WHERE reference = 'place-order'";
const TRIAL: CleanupTrial = {
  statements: [{ sql: DELETE, kind: "delete", table: "public.orders", rows: 1, shown: [] }],
  effects: [{ table: "public.orders", inserted: 0, updated: 0, deleted: 1 }],
};

/** The names of the tools each request of the sessions offered. */
const offered = (server: ScriptedServer) =>
  server.requests.map((request) => (request.body as { tools?: { function: { name: string } }[] }).tools?.map((tool) => tool.function.name) ?? []);

describe("the cleanup of the database of a test that writes", () => {
  it("is tried on the database the configuration lets the agents clean, and kept with the test", async () => {
    const reached: string[] = [];
    let read = 0;
    // The test placed an order after the first reading.
    const database: CleanupDatabase = {
      activity: async () => new Map([["public.orders", { inserted: (read += 1) === 1 ? 3 : 4, updated: 0, deleted: 0 }]]),
      trial: async () => TRIAL,
    };
    const turns = [
      [run(spec("place-order"), "r")],
      [{ id: "t", name: "try_cleanup", arguments: { source: "shop-db", statements: [DELETE] } }],
      [{ id: "c", name: "propose_test", arguments: { cleanup: true } }],
      DONE,
    ];
    const { outcome, server } = await design([...PLANNED, ...replies(turns)], {
      plan: false,
      cleanup: true,
      cleanupDatabase: (connectionString) => {
        reached.push(connectionString());
        return database;
      },
    });
    assert.deepEqual(reached, [DB_URL]);
    assert.ok(offered(server).some((tools) => tools.includes("try_cleanup")));
    const [kept] = stateOf(outcome).tests;
    assert.deepEqual(kept?.cleanup?.statements, [DELETE]);
    assert.deepEqual(kept?.cleanup?.trial, TRIAL);
  });

  it("is not compared with the database when its address is not set, and the journal says why", async () => {
    const env = Object.fromEntries(Object.entries(ENV).filter(([name]) => name !== "SHOP_DB_URL"));
    const { outcome } = await design([...PLANNED, ...replies([[run(spec("place-order"), "r")], [{ id: "c", name: "propose_test", arguments: {} }], DONE])], {
      plan: false,
      cleanup: true,
      env,
    });
    assert.match(
      messages(outcome),
      /The activity of shop-db could not be read before the scenario place-order ran: Environment variable SHOP_DB_URL is not set\./,
    );
  });
});
