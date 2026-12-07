import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { DesignedTest } from "@open-qa-stack/agents";
import { coupledBrief, coupledKinds, coupledTests, earlierFailures, passedLast, passedTests } from "../src/run/coupled-tests.ts";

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

  it("of the repository are sorted by what broke them, the suite run without the tests of the run only for those that may have passed before", async () => {
    const failed = [
      { path: "apps/shop/tests/orders/list.spec.ts", reason: "Expected 1 row." },
      { path: "apps/shop/tests/orders/read.spec.ts", reason: "Not found." },
      { path: "apps/shop/tests/orders/both.spec.ts", reason: "Half." },
      { path: "apps/shop/tests/orders/old.spec.ts", reason: "Old." },
      { path: "apps/shop/tests/orders/new.spec.ts", reason: "New." },
    ];
    const without = [
      { id: "chromium › orders/list.spec.ts:3 › lists", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/read.spec.ts:3 › reads", verdict: "failed" as const, reason: "Not found." },
      { id: "chromium › orders/both.spec.ts:3 › one", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/both.spec.ts:9 › other", verdict: "failed" as const, reason: "Half." },
    ];
    const before = new Map([
      ["apps/shop/tests/orders/read.spec.ts", true],
      ["apps/shop/tests/orders/old.spec.ts", false],
    ]);
    let runs = 0;
    const sorted = await earlierFailures(
      failed,
      (path) => before.get(path),
      async () => (runs++, without),
    );
    assert.deepEqual(sorted, {
      broken: [{ ...failed[0], earlier: true }],
      byData: [failed[1]],
      before: [failed[2], failed[3], failed[4]],
    });
    assert.equal(runs, 1);
    const none = await earlierFailures(
      [failed[3]!],
      (path) => before.get(path),
      async () => (runs++, without),
    );
    assert.deepEqual(none, { broken: [], byData: [], before: [failed[3]] });
    assert.equal(runs, 1);
  });

  it("passed in a run when each of their cases did, and the last time the instance ran them against the environment", () => {
    const verdicts = [
      { id: "chromium › orders/list.spec.ts:3 › lists", verdict: "passed" as const, reason: "" },
      { id: "chromium › orders/both.spec.ts:9 › other", verdict: "failed" as const, reason: "Half." },
    ];
    assert.deepEqual(
      passedTests(["apps/shop/tests/orders/list.spec.ts", "apps/shop/tests/orders/both.spec.ts", "apps/shop/tests/orders/gone.spec.ts"], verdicts),
      new Set(["apps/shop/tests/orders/list.spec.ts"]),
    );
    const at = { title: "t", ranAt: "2026-11-12T12:00:00.000Z" };
    const last = [
      { ...at, path: "a.spec.ts", verdict: "passed" as const, environment: "local" },
      { ...at, path: "a.spec.ts", verdict: "flaky" as const },
      { ...at, path: "b.spec.ts", verdict: "failed" as const, environment: "local" },
      { ...at, path: "c.spec.ts", verdict: "failed" as const, environment: "staging" },
    ];
    assert.equal(passedLast(last, "a.spec.ts", "local"), true);
    assert.equal(passedLast(last, "b.spec.ts", "local"), false);
    assert.equal(passedLast(last, "c.spec.ts", "local"), undefined);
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
