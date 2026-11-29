import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { changedUnder, updateRequest, type ExecutionResult, type FailureReading } from "../src/index.ts";

/** A reading of the analyst, as what it says. */
const read = (qualification: FailureReading["qualification"], text = "The heading was renamed."): FailureReading => ({
  qualification,
  confidence: 0.8,
  sources: [{ kind: "failure", reference: "step 2" }],
  text,
});

/** A result of a test of the orders. */
const result = (title: string, extra: Partial<ExecutionResult> = {}): ExecutionResult => ({
  path: "apps/shop/tests/orders.spec.ts",
  title,
  project: "shop",
  verdict: "failed",
  durationMs: 10,
  ...extra,
});

describe("the tests the application changed under", () => {
  it("are the failed ones the analyst read as an intended change, unless a person qualified them otherwise, or so when it did not", () => {
    const results = [
      result("Renamed", { reading: read("intended_change") }),
      result("Broken", { reading: read("probable_regression") }),
      result("Corrected", { reading: read("intended_change"), qualifications: [{ qualification: "probable_regression", at: "2026-11-29T10:00:00.000Z" }] }),
      result("Told", { reading: { unavailable: "No model." }, qualifications: [{ qualification: "intended_change", at: "2026-11-29T10:00:00.000Z" }] }),
      result("Unread", { reading: { unavailable: "No model." } }),
      result("Passed", { verdict: "passed", reading: read("intended_change") }),
      result("Never read"),
    ];
    assert.deepEqual(
      changedUnder(results).map(({ title }) => title),
      ["Renamed", "Told"],
    );
  });

  it("are asked to be repaired, each with what the analyst read of it, keeping to what it verifies", () => {
    assert.equal(
      updateRequest([result("Renamed", { reading: read("intended_change") }), result("Told")]),
      [
        "Repair these tests: they failed because the application changed on purpose, as the failure analyst read it, and each must follow the change.",
        "- apps/shop/tests/orders.spec.ts › Renamed: The heading was renamed.",
        "- apps/shop/tests/orders.spec.ts › Told.",
        "Keep to what each verifies: change only what the application changed.",
      ].join("\n"),
    );
  });
});
