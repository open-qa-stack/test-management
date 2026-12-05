import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { answer, toolCalls } from "@open-qa-stack/testing";
import { sessionResultOf } from "@open-qa-stack/domain";
import { chain, journalOf, MODEL, ran, sessionChain, stateOf, submit } from "./run-support.ts";

const ASKED = "Do we already have tests of the listing of the orders?";

/** A catalogue of the tests the instance keeps: one test of the listing of the orders. */
const catalog = {
  tests: async () => [
    {
      path: "apps/shop/tests/orders/list-orders.spec.ts",
      title: "List the orders",
      steps: ["Get the orders"],
      tags: ["@level-functional"],
      applications: ["shop"],
      level: "functional",
      domain: "orders",
    },
  ],
  source: async () => undefined,
};

/** The steps a run framed, in order. */
const framed = (root: string) => journalOf(root).flatMap((entry) => (entry.event === "started" ? [entry.step] : []));

describe("the reception of what a run is asked", () => {
  it("answers a question alone: nothing is mapped, designed or run, and the run ends as answered", async () => {
    const run = await ran(
      [
        { body: { data: [] } },
        { body: toolCalls(MODEL, [submit("find_tests", { text: "orders" }, "f1")]) },
        { body: answer(MODEL, "One functional test lists the orders: apps/shop/tests/orders/list-orders.spec.ts.") },
      ],
      { environment: "local", brief: ASKED, reception: catalog, branch: "oqas/design-first" },
    );
    assert.equal(run.code, 0, run.err);
    // The turn answered keeps the branch of the turns before, which the next one goes on with.
    assert.equal(stateOf(run.root).branch, "oqas/design-first");
    assert.deepEqual(framed(run.root), ["configuration", "prerequisites", "reception", "summary"]);
    const state = stateOf(run.root);
    assert.equal(state.answered, true);
    assert.deepEqual(state.designed, []);
    assert.equal(sessionResultOf({ ...state }).outcome, "answered");
    const found = JSON.stringify(run.server.requests.at(-1)?.body);
    assert.match(found, /1 test matches/);
  });

  it("has the tests asked for designed at the levels the receptionist chose, then goes on as a run that designs", async () => {
    const run = await ran(sessionChain(), { environment: "local", brief: "Test the listing of the orders.", reception: catalog });
    assert.equal(run.code, 0, run.err);
    assert.deepEqual(framed(run.root), ["configuration", "prerequisites", "reception", "cartography", "design", "execution", "summary"]);
    assert.equal(stateOf(run.root).answered, undefined);
    assert.equal(stateOf(run.root).designed.length, 3);
  });

  it("stops the run as interrupted when the receptionist cannot read what was asked", async () => {
    const run = await ran([{ body: { data: [] } }, { body: { error: { message: "The model is down." } } }], {
      environment: "local",
      brief: ASKED,
      reception: catalog,
    });
    assert.equal(run.code, 5, run.err);
    assert.deepEqual(framed(run.root), ["configuration", "prerequisites", "reception", "summary"]);
    assert.ok(
      journalOf(run.root).some(
        (entry) => entry.step === "reception" && entry.event === "error" && entry.message.startsWith("The session of the receptionist failed"),
      ),
    );
  });

  it("asks the receptionist nothing in a run without a brief: it maps, or designs, at once", async () => {
    const run = await ran(chain().slice(0, 6), { environment: "local", reception: catalog, purpose: "map" });
    assert.equal(run.code, 0, run.err);
    assert.deepEqual(framed(run.root), ["configuration", "prerequisites", "cartography", "summary"]);
  });
});
