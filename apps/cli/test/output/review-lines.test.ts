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
});
