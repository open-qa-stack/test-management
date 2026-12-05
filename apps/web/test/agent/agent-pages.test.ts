import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { AgentPages } from "../../src/agent/agent-pages.ts";

/** A page event of an application. */
const page = (application: string, event: object) => ({ kind: "page" as const, application, generation: 1, event });

describe("the pages of the agents, shown one at a time", () => {
  it("play the page of the application that told last, from its document whole, and each event of the one shown", () => {
    const pages = new AgentPages();
    const meta = { type: 4, data: { width: 1280 } };
    assert.equal(pages.take(page("shop", { type: 3 })), undefined);
    assert.deepEqual(pages.take(page("shop", meta)), { kind: "replay", application: "shop", width: 1280, events: [meta] });
    assert.deepEqual(pages.take(page("shop", { type: 2 })), { kind: "add", event: { type: 2 } });
    const desk = { type: 4, data: {} };
    assert.deepEqual(pages.take(page("desk", desk)), { kind: "replay", application: "desk", width: undefined, events: [desk] });
    // Back to the shop: its page is played again from its document whole, with what came since.
    assert.deepEqual(pages.take(page("shop", { type: 3 })), { kind: "replay", application: "shop", width: 1280, events: [meta, { type: 2 }, { type: 3 }] });
    // A document whole of the page shown starts it anew.
    assert.deepEqual(pages.take(page("shop", meta)), { kind: "replay", application: "shop", width: 1280, events: [meta] });
  });
});
