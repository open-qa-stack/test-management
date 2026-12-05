import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { TestProposal } from "@open-qa-stack/domain";
import { proposalLines, reviewLine } from "../../src/output/review-lines.ts";

/** A test the agents rewrote, as the review tells it. */
const UPDATE: TestProposal = {
  id: "t1",
  path: "apps/shop/tests/orders.spec.ts",
  title: "List the orders",
  application: "shop",
  domain: "orders",
  feature: "listing",
  level: "functional",
  kind: "functional",
  branch: "oqas/design-1",
  designedAt: "2026-11-29T10:00:00.000Z",
  verdict: "passed",
  runs: 1,
  reviewed: false,
  remarkCount: 0,
  status: "in_review",
  version: 0,
  update: true,
  intent: "The orders are listed.",
  sources: [],
  steps: [],
  reason: "It passed.",
  remarks: [],
  files: [{ path: "apps/shop/tests/orders.spec.ts", content: "new\n", added: 1 }],
  before: "line one\nline two\n",
};

describe("the lines of the review", () => {
  it("tell an update, and the text it rewrites", () => {
    assert.equal(reviewLine(UPDATE), "t1  to review, update  List the orders  (shop › orders, functional; passed after 1 run; not reviewed)");
    assert.equal(proposalLines(UPDATE).at(-1), "It rewrites apps/shop/tests/orders.spec.ts, which had 2 lines when its design started.");
    const { update: _update, before: _before, ...added } = UPDATE;
    assert.equal(reviewLine(added), "t1  to review  List the orders  (shop › orders, functional; passed after 1 run; not reviewed)");
    assert.equal(proposalLines(added).at(-1), "Files: apps/shop/tests/orders.spec.ts (+1)");
  });

  it("tell an update that changes blocks, and how many tests follow each file of them", () => {
    const blocks = [
      { path: "apps/shop/blocks/orders.ts", application: "shop", names: ["openOrders", "closeOrders"], tests: 3 },
      { path: "apps/shop/blocks/cart.ts", application: "shop", names: ["openCart"], tests: 1 },
    ];
    assert.equal(
      reviewLine({ ...UPDATE, blocks }),
      "t1  to review, update of blocks  List the orders  (shop › orders, functional; passed after 1 run; not reviewed)",
    );
    assert.deepEqual(proposalLines({ ...UPDATE, blocks }).slice(-2), [
      "It changes the blocks openOrders, closeOrders of apps/shop/blocks/orders.ts: 3 tests follow them.",
      "It changes the blocks openCart of apps/shop/blocks/cart.ts: 1 test follows them.",
    ]);
    const replayed = [
      { path: "apps/shop/tests/a.spec.ts", verdict: "passed" as const },
      { path: "apps/shop/tests/b.spec.ts", verdict: "failed" as const, failedStep: "2. Pay" },
    ];
    assert.deepEqual(proposalLines({ ...UPDATE, blocks, replayed }).slice(-2), [
      "Run again: apps/shop/tests/a.spec.ts passed",
      "Run again: apps/shop/tests/b.spec.ts failed at 2. Pay",
    ]);
  });

  it("tell the blocks a test proposes, the applications a journey goes through, and the blocks to validate before it", () => {
    const { update: _update, before: _before, ...added } = UPDATE;
    const lines = proposalLines({
      ...added,
      applications: ["shop", "desk"],
      newBlocks: [{ application: "shop", name: "openCart", title: "Open the cart", path: "apps/shop/blocks/cart.ts", reason: "No block opens the cart." }],
      borrowed: [
        { application: "desk", name: "openTicket", path: "apps/desk/blocks/tickets.ts", proposal: "t2", title: "A ticket opens", status: "in_review" },
        { application: "desk", name: "closeTicket", path: "apps/desk/blocks/tickets.ts", proposal: "t3", title: "A ticket closes", status: "validated" },
      ],
    });
    assert.deepEqual(lines.slice(-4), [
      "Goes through: shop → desk",
      "Proposes the block shop/openCart in apps/shop/blocks/cart.ts: No block opens the cart.",
      'Uses the block desk/openTicket, proposed with "A ticket opens": validate that test first',
      'Uses the block desk/closeTicket, proposed with "A ticket closes": validated',
    ]);
  });
});
