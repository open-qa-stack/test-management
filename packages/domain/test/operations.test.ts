import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { OPERATIONS, SCREEN_OPERATIONS, operationIds } from "../src/index.ts";

describe("the operations of the engine", () => {
  it("are named Class.method, each once, in the order of the list", () => {
    const ids = operationIds();
    assert.equal(ids.length, Object.values(OPERATIONS).flat().length);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(ids.slice(0, 2), ["Sessions.project", "Sessions.sessions"]);
    assert.equal(ids.at(-1), "SharedBrowsers.recordRun");
  });

  it("that need a screen are operations of the list, on the browsers of the instance or the one of the agents of a session", () => {
    const ids = new Set(operationIds());
    for (const id of SCREEN_OPERATIONS)
      assert.ok(ids.has(id) && (id.startsWith("SharedBrowsers.") || id === "Sessions.screen" || id === "Sessions.designate"), id);
  });
});
