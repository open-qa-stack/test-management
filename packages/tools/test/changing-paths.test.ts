import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { changingPaths, MAX_CHANGING_PATHS } from "../src/api/changing-paths.ts";

describe("the values that changed between two answers of one call", () => {
  it("are none for the same body, the whole body for a value that changed at its root, and at most the bound", () => {
    assert.deepEqual(changingPaths({ a: [1, { b: null }] }, { a: [1, { b: null }] }), []);
    assert.deepEqual(changingPaths("t1", "t2"), [""]);
    assert.deepEqual(changingPaths([1], { 0: 1 }), [""]);
    const many = Object.fromEntries(Array.from({ length: MAX_CHANGING_PATHS + 5 }, (_, at) => [`k${at}`, at]));
    assert.equal(changingPaths(many, {}).length, MAX_CHANGING_PATHS);
  });
});
