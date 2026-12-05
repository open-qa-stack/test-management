import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { blocksInReview } from "../src/test-review/blocks-in-review.ts";

const NEW = { application: "shop", name: "payOrder", title: "Pay an order", path: "apps/shop/blocks/pay.ts", reason: "No block pays." };
const CHANGED = { path: "apps/shop/blocks/cart.ts", application: "shop", names: ["addToCart", "emptyCart"], tests: 3 };

describe("the blocks the tests to review create or change", () => {
  it("are those of the tests in review or in correction, each with the test that proposes it", () => {
    const tests = [
      { id: "t1", title: "Pay", status: "in_review" as const, newBlocks: [NEW] },
      { id: "t2", title: "Fix the cart", status: "in_correction" as const, blocks: [CHANGED] },
      { id: "t3", title: "Validated", status: "validated" as const, newBlocks: [NEW] },
      { id: "t4", title: "Aside", status: "set_aside" as const, blocks: [CHANGED] },
      { id: "t5", title: "Plain", status: "in_review" as const },
    ];
    assert.deepEqual(blocksInReview(tests), [
      { application: "shop", name: "payOrder", path: "apps/shop/blocks/pay.ts", title: "Pay an order", change: "new", proposal: { id: "t1", title: "Pay" } },
      { application: "shop", name: "addToCart", path: "apps/shop/blocks/cart.ts", change: "update", proposal: { id: "t2", title: "Fix the cart" } },
      { application: "shop", name: "emptyCart", path: "apps/shop/blocks/cart.ts", change: "update", proposal: { id: "t2", title: "Fix the cart" } },
    ]);
  });
});
