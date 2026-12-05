import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ChainedBlock, ChainedRelay } from "../src/blocks/journey.ts";
import { blockRequirements } from "../src/blocks/block-requirements.ts";

/** A block of a chain, given its inputs. */
const block = (number: number, name: string, inputs: ChainedBlock["inputs"] = []): ChainedBlock => ({
  kind: "block",
  number,
  application: "shop",
  name,
  title: `Title of ${name}`,
  path: `apps/shop/blocks/${name}.ts`,
  inputs,
  outputs: [],
});

const RELAY: ChainedRelay = { kind: "relay", from: "shop", to: "desk", after: 1 };

describe("what each block needs before it", () => {
  it("is each block before whose output a chain gives to one of its inputs, once, in the order first read", () => {
    const first = [
      block(1, "signIn"),
      RELAY,
      block(2, "openCart", [
        { name: "session", source: { block: 1, data: "session" } },
        { name: "customer", source: { data: "customers.max" } },
        { name: "type", source: { value: '"car"' } },
      ]),
      block(3, "pay", [{ name: "cart", source: { block: 2, data: "cartId" } }]),
    ];
    const second = [block(1, "signIn"), block(2, "openCart", [{ name: "session", source: { block: 1, data: "token" } }])];
    const requirements = blockRequirements([{ chain: first }, { chain: second }]);
    assert.deepEqual([...requirements.keys()], ["apps/shop/blocks/openCart.ts#openCart", "apps/shop/blocks/pay.ts#pay"]);
    assert.deepEqual(requirements.get("apps/shop/blocks/openCart.ts#openCart"), [
      { application: "shop", name: "signIn", title: "Title of signIn", path: "apps/shop/blocks/signIn.ts", input: "session", data: "session" },
    ]);
    assert.deepEqual(requirements.get("apps/shop/blocks/pay.ts#pay"), [
      { application: "shop", name: "openCart", title: "Title of openCart", path: "apps/shop/blocks/openCart.ts", input: "cart", data: "cartId" },
    ]);
  });

  it("is nothing for chains whose blocks are given nothing from another", () => {
    assert.equal(blockRequirements([{ chain: [block(1, "signIn"), RELAY] }]).size, 0);
  });
});
