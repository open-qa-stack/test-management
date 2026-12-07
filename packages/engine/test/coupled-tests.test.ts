import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { DesignedTest } from "@open-qa-stack/agents";
import { brokenTests, coupledBrief, coupledKinds, coupledTests } from "../src/run/coupled-tests.ts";

/** A test of a design, with the verdict of its last run while it was written. */
const designed = (path: string, verdict: DesignedTest["verdict"]): DesignedTest => ({ path, scenario: path, verdict, classes: [], runs: [] });

describe("the tests coupled to the data", () => {
  it("are those that passed when written and failed in the suite, with the reasons of their failed cases", () => {
    const tests = [
      designed("apps/shop/tests/orders/list.spec.ts", "passed"),
      designed("apps/shop/tests/orders/create.spec.ts", "passed"),
      designed("apps/shop/tests/orders/gone.spec.ts", "failed"),
    ];
    const verdicts = [
      { id: "chromium › orders/list.spec.ts:4 › lists › the orders", verdict: "failed" as const, reason: "Expected 1-1 of 1." },
      { id: "chromium › orders/list.spec.ts:12 › lists › the first", verdict: "failed" as const, reason: "Expected row 1." },
      { id: "chromium › orders/create.spec.ts:3 › creates", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/gone.spec.ts:3 › follows", verdict: "failed" as const, reason: "Not found." },
      { id: "malformed", verdict: "failed" as const, reason: "No file." },
    ];
    assert.deepEqual(coupledTests(tests, verdicts), [{ path: "apps/shop/tests/orders/list.spec.ts", reason: "Expected 1-1 of 1. Expected row 1." }]);
  });

  it("are asked for repair by a brief that names them and says why", () => {
    assert.equal(
      coupledBrief([
        { path: "a.spec.ts", reason: "x" },
        { path: "b.spec.ts", reason: "y" },
      ]),
      "Repair the tests a.spec.ts, b.spec.ts: each passed alone when it was written, and failed when the whole suite ran, after the tests that change the data.",
    );
  });

  it("are repaired by a design of their kind: those of the screens, then those of the APIs", () => {
    const repository = { appsDir: "apps", testsDir: "tests" };
    const screen = { path: "apps/shop/tests/orders/list.spec.ts", reason: "x" };
    const api = { path: "apps/shop/tests/api/orders/read.spec.ts", reason: "y" };
    assert.deepEqual(coupledKinds([api, screen], repository), [
      { api: false, tests: [screen] },
      { api: true, tests: [api] },
    ]);
    assert.deepEqual(coupledKinds([api], repository), [{ api: true, tests: [api] }]);
  });

  it("match a test named by its file alone", () => {
    const verdicts = [{ id: "chromium › list.spec.ts:1 › lists", verdict: "failed" as const, reason: "r" }];
    assert.deepEqual(coupledTests([designed("list.spec.ts", "passed")], verdicts), [{ path: "list.spec.ts", reason: "r" }]);
  });

  it("of the repository are those the tests of the run broke: they passed when the suite ran without them", () => {
    const failed = [
      { path: "apps/shop/tests/orders/list.spec.ts", reason: "Expected 1 row." },
      { path: "apps/shop/tests/orders/read.spec.ts", reason: "Not found." },
      { path: "apps/shop/tests/orders/both.spec.ts", reason: "Half." },
    ];
    const without = [
      { id: "chromium › orders/list.spec.ts:3 › lists", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/read.spec.ts:3 › reads", verdict: "failed" as const, reason: "Not found." },
      { id: "chromium › orders/both.spec.ts:3 › one", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/both.spec.ts:9 › other", verdict: "failed" as const, reason: "Half." },
    ];
    assert.deepEqual(brokenTests(failed, without), [{ path: "apps/shop/tests/orders/list.spec.ts", reason: "Expected 1 row.", earlier: true }]);
  });

  it("of the repository are asked for repair apart, and a screen compared is told to mask only what changes", () => {
    assert.equal(
      coupledBrief([
        { path: "a.spec.ts", reason: "x" },
        { path: "b.spec.ts", reason: "Error: expect(page).toHaveScreenshot(expected) failed", earlier: true },
      ]),
      "Repair the tests a.spec.ts: each passed alone when it was written, and failed when the whole suite ran, after the tests that change the data. " +
        "Repair the tests b.spec.ts, which the repository had: each passed when the suite ran without the tests this design added, and failed after them, which change data it relies on. Repair whichever test is at fault: the new one, with data of its own or a last step that puts back what it changed, or the earlier one, with data of its own. " +
        "A test that compares a screen masks only the values that change, each by its element, never a whole table or page, and never raises the tolerance; when other tests add rows to what it shows, it gets data of its own instead.",
    );
    assert.match(
      coupledBrief([{ path: "c.spec.ts", reason: "r", earlier: true }]),
      /^Repair the tests c\.spec\.ts, which the repository had: .* with data of its own\.$/,
    );
  });
});
