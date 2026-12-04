import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { executionSteps } from "../src/index.ts";

/** A step of a report, failed when said, holding the steps given. */
const step = (title: string, failed = false, steps: readonly object[] = []) => ({ title, ...(failed ? { error: { message: "Error" } } : {}), steps });

/** A report whose tests made, at their last attempt, the steps given, after an attempt that failed everywhere. */
function report(...tests: readonly (readonly object[] | undefined)[]): string {
  const specs = tests.map((steps, at) => ({
    title: `t${at}`,
    file: `orders/t${at}.spec.ts`,
    line: 3,
    tests: [
      {
        projectName: "shop",
        status: "expected",
        expectedStatus: "passed",
        results:
          steps === undefined
            ? []
            : [
                { status: "failed", steps: [step("Open the orders", true)] },
                { status: "passed", steps },
              ],
      },
    ],
  }));
  return JSON.stringify({ suites: [{ title: "orders", file: "orders", specs }] });
}

describe("the steps of an execution", () => {
  it("are each title once, at any depth of the last attempt of each test, failed when it failed in one test", () => {
    const json = report(
      [step("1. Open", false, [step("Open the orders"), step("Read an order", true)])],
      [step("Open the orders", true), { title: "Close" }],
      undefined,
    );
    assert.deepEqual(executionSteps(json), [
      { title: "1. Open", result: "passed" },
      { title: "Open the orders", result: "failed" },
      { title: "Read an order", result: "failed" },
      { title: "Close", result: "passed" },
    ]);
  });

  it("are none for a report that cannot be read, or whose last attempt holds no step", () => {
    const stepless = report([]).replaceAll(',"steps":[]', "");
    assert.ok(!stepless.includes('"status":"passed","steps"'));
    assert.deepEqual([executionSteps("not a report"), executionSteps(stepless)], [[], []]);
  });
});
