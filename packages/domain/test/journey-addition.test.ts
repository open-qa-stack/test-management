import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ChainedBlock, Journey } from "../src/blocks/journey.ts";
import { additionRequest, additionSources, sameSource, type JourneyAddition } from "../src/blocks/journey-addition.ts";

/** A block of the chain, giving back what it is told. */
const block = (number: number, name: string, outputs: readonly string[] = []): ChainedBlock => ({
  kind: "block",
  number,
  application: "shop",
  name,
  title: `Title of ${name}`,
  path: `apps/shop/blocks/${name}.ts`,
  inputs: [],
  outputs,
});

const JOURNEY: Pick<Journey, "path" | "chain" | "data"> = {
  path: "journeys/order.spec.ts",
  chain: [block(1, "addToCart", ["cartId"]), { kind: "relay", from: "shop", to: "desk", after: 1 }, block(2, "shipOrder", ["parcel", "label"])],
  data: [
    { name: "customers.max", readers: [1] },
    { name: "cartId", producer: 1, readers: [2] },
  ],
};

const ADDITION: JourneyAddition = {
  block: { application: "bank", name: "pay", title: "Pay an order", path: "apps/bank/blocks/pay.ts" },
  position: 1,
  inputs: [
    { name: "cart", source: { block: 1, data: "cartId" } },
    { name: "card", source: { data: "customers.max" } },
  ],
  check: "  the order\n is paid ",
};

describe("the sources of a block added to a journey", () => {
  it("are what the blocks before it give back, then the data of the test", () => {
    assert.deepEqual(additionSources(JOURNEY, 2), [
      { block: 1, data: "cartId" },
      { block: 2, data: "parcel" },
      { block: 2, data: "label" },
      { data: "customers.max" },
    ]);
  });

  it("are the data of the test alone at the start", () => {
    assert.deepEqual(additionSources(JOURNEY, 0), [{ data: "customers.max" }]);
  });

  it("tell whether two name the same", () => {
    assert.equal(sameSource({ block: 1, data: "cartId" }, { block: 1, data: "cartId" }), true);
    assert.equal(sameSource({ block: 1, data: "cartId" }, { block: 2, data: "cartId" }), false);
    assert.equal(sameSource({ block: 1, data: "cartId" }, { data: "cartId" }), false);
    assert.equal(sameSource({ data: "cartId" }, { data: "cartId" }), true);
    assert.equal(sameSource({ data: "cartId" }, { block: 1, data: "cartId" }), false);
    assert.equal(sameSource({ data: "cartId" }, { data: "other" }), false);
  });
});

describe("the request to add a block to a journey", () => {
  it("names the journey, the block, its place, its inputs and what to verify", () => {
    assert.equal(
      additionRequest(JOURNEY, ADDITION),
      [
        'Change the journey journeys/order.spec.ts: add the block pay ("Pay an order") of apps/bank/blocks/pay.ts, after block 1, addToCart.',
        "Give it: cart ← what block 1 gives back, bound to cartId; card ← the test data customers.max.",
        "After it, verify: the order is paid",
        "Keep every other step of the journey as it is.",
      ].join("\n"),
    );
  });

  it("puts a block without inputs at the start", () => {
    const request = additionRequest(JOURNEY, { ...ADDITION, position: 0, inputs: [] });
    assert.match(request, /at the start, before every block\.\nAfter it, verify/);
  });
});
