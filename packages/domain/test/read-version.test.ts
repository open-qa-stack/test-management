import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { readVersionOf } from "../src/index.ts";

describe("the version a decision is made from", () => {
  it("is a whole number from 0, none when the body gives none, and anything else is refused", () => {
    assert.equal(readVersionOf({ version: 0 }), 0);
    assert.equal(readVersionOf({ version: 3, status: "fixed" }), 3);
    for (const body of [{}, { status: "fixed" }, null, "version", 2]) assert.equal(readVersionOf(body), undefined, JSON.stringify(body));
    for (const version of [-1, 1.5, "1", null, true])
      assert.equal(readVersionOf({ version }), "The version a decision is made from is a whole number from 0.", String(version));
  });
});
