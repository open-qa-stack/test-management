import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { JourneyReading } from "@open-qa-stack/domain";
import { journeyLines } from "../../src/output/journey-lines.ts";

const JOURNEY: JourneyReading = {
  path: "journeys/order.spec.ts",
  chain: [
    {
      kind: "block",
      number: 1,
      application: "shop",
      name: "addToCart",
      title: "Add to the cart",
      path: "apps/shop/blocks/cart.ts",
      inputs: [{ name: "customer", source: { data: "customers.max" } }],
      outputs: [],
      passage: { state: "passed", duration: 120 },
    },
    { kind: "relay", from: "shop", to: "desk", after: 1, passage: { state: "failed", duration: 5000 } },
    {
      kind: "block",
      number: 2,
      application: "desk",
      name: "ship",
      title: "Ship",
      path: "apps/desk/blocks/ship.ts",
      inputs: [],
      outputs: [],
      passage: { state: "not_run" },
    },
  ],
  passage: { execution: "e1", ranAt: "2026-12-05T10:00:00.000Z", environment: "local", status: "unexpected" },
  applications: [],
  data: [],
};

describe("the lines of a journey", () => {
  it("tell its latest passage, how each block and relay ended, and where an input comes from", () => {
    assert.deepEqual(journeyLines(JOURNEY), [
      "journeys/order.spec.ts  last unexpected in execution e1 at 2026-12-05T10:00:00.000Z on local",
      '  1. shop  addToCart  "Add to the cart"  passed in 120 ms',
      "     customer ← customers.max",
      "  relay shop → desk  failed in 5000 ms",
      '  2. desk  ship  "Ship"  not run',
    ]);
  });

  it("leave out the environment of a passage that does not tell it", () => {
    const { environment: _environment, ...passage } = JOURNEY.passage!;
    assert.equal(journeyLines({ ...JOURNEY, passage })[0], "journeys/order.spec.ts  last unexpected in execution e1 at 2026-12-05T10:00:00.000Z");
  });
});
