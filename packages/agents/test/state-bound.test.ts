import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ScreenWatch, WatchedAction } from "../src/designer/screen-watch.ts";
import { stateBoundResults } from "../src/designer/state-bound.ts";

/** What the agent did: a click of the screens, then a call that listed two records. */
const watch = {
  action: (number: number) =>
    ({
      1: { number: 1, application: "shop" },
      2: {
        number: 2,
        application: "shop",
        answer: { method: "GET", path: "/orders", status: 200, body: { orders: [{ orderId: "o1" }, { orderId: "o2" }] }, sent: [] },
      },
    })[number] as WatchedAction | undefined,
} as unknown as ScreenWatch;

/** A scenario of one step, done by the actions given, that expects the texts and the values given. */
const expecting = (actions: number[], shows: string[], values: { path: string; value: unknown }[] = []) => ({
  id: "orders",
  steps: [{ actions, expects: [{ shows, values }] }],
});

describe("the expected results that hold only in the state of the data", () => {
  it("are the texts that count what a list holds: a pager, or a count of results", () => {
    const found = stateBoundResults(expecting([1], ["Orders", "1 - 1 of 1", "3 results", "21 – 40 sur 57", "Order 1 of the day"]), watch);
    assert.deepEqual(
      found.map((result) => result.what),
      [
        'scenario orders, expect 1.1 expects "1 - 1 of 1", which counts what a list holds',
        'scenario orders, expect 1.1 expects "3 results", which counts what a list holds',
        'scenario orders, expect 1.1 expects "21 – 40 sur 57", which counts what a list holds',
      ],
    );
    assert.deepEqual(found[0], { key: "orders#text#1 - 1 of 1", scenario: "orders", what: found[0]!.what });
  });

  it("are the values taken at a position in a list of records, by the last call of the step", () => {
    const values = [
      { path: "orders.1.orderId", value: "o2" },
      { path: "orders", value: null },
      { path: "orders.x", value: null },
      { path: "count.0", value: 1 },
    ];
    assert.deepEqual(
      stateBoundResults(expecting([1, 2], [], values), watch).map((result) => result.key),
      ["orders#value#orders.1.orderId"],
    );
    // A step without a call answered has no body to read.
    assert.deepEqual(stateBoundResults(expecting([1, 9], [], values), watch), []);
  });
});
