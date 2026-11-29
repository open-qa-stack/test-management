import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ListedDefect } from "@open-qa-stack/domain";
import { defectLine } from "../../src/output/defect-lines.ts";

/** An open defect of the test of the orders. */
const DEFECT: ListedDefect = {
  id: "D-1",
  title: "The total is wrong",
  severity: "S1",
  description: "",
  test: { path: "a.spec.ts", title: "The orders are listed" },
  status: "open",
  stage: "open",
  openedAt: "2026-11-30T01:00:00.000Z",
  version: 1,
};

describe("the line of a defect", () => {
  it("tells the campaigns it keeps from passing, when it keeps some", () => {
    assert.equal(defectLine(DEFECT), "D-1  S1  open  The total is wrong  (The orders are listed, a.spec.ts; reported 2026-11-30T01:00:00.000Z)");
    assert.equal(
      defectLine({
        ...DEFECT,
        blocks: [
          { id: "c1", name: "Release 4.2" },
          { id: "c2", name: "Nightly" },
        ],
      }),
      "D-1  S1  open  The total is wrong  (The orders are listed, a.spec.ts; reported 2026-11-30T01:00:00.000Z; keeps Release 4.2, Nightly from passing)",
    );
  });
});
