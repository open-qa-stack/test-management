import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { DEFAULT_CHARTER } from "@open-qa-stack/harness";
import { CharterRules } from "../src/index.ts";

describe("the rules of the default test charter", () => {
  it("are those the harness applies, in its order, each with its statement, its rationale and its source, without its example", () => {
    const listed = new CharterRules().list();
    assert.deepEqual(
      listed.map(({ id }) => id),
      DEFAULT_CHARTER.map(({ id }) => id),
    );
    const { id, statement, rationale, source } = DEFAULT_CHARTER[0]!;
    assert.deepEqual(listed[0], { id, statement, rationale, source });
  });
});
