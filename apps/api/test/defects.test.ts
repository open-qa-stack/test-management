import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { DefectRefusedError, StaleVersionError } from "@open-qa-stack/domain";
import { expectedProblem } from "../src/problems/expected-problem.ts";
import { problemOf } from "../src/problems/problem-kinds.ts";

describe("a move of a defect its life does not allow", () => {
  it("is told defect_refused, with where the defect can go", () => {
    const why = "The defect D-1 is closed: from there it can be open.";
    assert.deepEqual(expectedProblem(new DefectRefusedError(why)), { ...problemOf("defect_refused", why), status: 409 });
  });
});

describe("a decision made from a version another replaced", () => {
  it("is told stale_version, with where it stands now", () => {
    const stale = new StaleVersionError("The defect D-1 is fixed", 1, 2);
    assert.deepEqual(expectedProblem(stale), {
      ...problemOf("stale_version", "The defect D-1 is fixed now, at version 2: the decision was made from version 1. Read it again, then decide."),
      status: 409,
    });
  });
});
