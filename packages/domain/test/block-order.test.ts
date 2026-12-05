import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { blockOrderRefusal, borrowedBlocks, followersOf, type BlockedProposal } from "../src/test-review/block-order.ts";

const BRANCH = "oqas/design-20261205T090000Z";
const quote = {
  application: "customer-self-service",
  name: "requestQuote",
  title: "Request a quote",
  path: "apps/customer-self-service/blocks/quotes.ts",
  reason: "No block requests a quote.",
};
const answer = {
  application: "policy-management",
  name: "answerQuote",
  title: "Answer a quote",
  path: "apps/policy-management/blocks/quotes.ts",
  reason: "No block answers a quote.",
};

/** The test of the self-service that created the block requesting a quote. */
const REQUEST: BlockedProposal = { id: "t1", title: "A customer requests a quote", branch: BRANCH, newBlocks: [quote], status: "in_review" };
/** The test of the policy management that created the block answering it. */
const ANSWER: BlockedProposal = { id: "t2", title: "A quote is answered", branch: BRANCH, newBlocks: [answer], status: "validated" };
/** The journey that chains both, and a block of the repository. */
const JOURNEY: BlockedProposal = {
  id: "j1",
  title: "Quote to policy",
  branch: BRANCH,
  reusedBlocks: ["customer-self-service/signIn", "customer-self-service/requestQuote", "policy-management/answerQuote"],
  status: "in_review",
};

describe("the blocks a journey uses that its design proposed with other tests", () => {
  it("are those created for another test of its design, each with that test and where it stands, a block of the repository left out", () => {
    const elsewhere = { ...REQUEST, id: "t9", branch: "oqas/design-other" };
    assert.deepEqual(borrowedBlocks(JOURNEY, [elsewhere, REQUEST, ANSWER, JOURNEY]), [
      {
        application: "customer-self-service",
        name: "requestQuote",
        path: quote.path,
        proposal: "t1",
        title: "A customer requests a quote",
        status: "in_review",
      },
      { application: "policy-management", name: "answerQuote", path: answer.path, proposal: "t2", title: "A quote is answered", status: "validated" },
    ]);
    assert.deepEqual(borrowedBlocks(REQUEST, [REQUEST, JOURNEY]), []);
  });
});

describe("criterion 3 and 6: a journey is validated after the blocks it uses, a rule of the domain", () => {
  it("is refused while a block it uses was proposed with a test not validated, naming the block and that test", () => {
    const borrowed = borrowedBlocks(JOURNEY, [REQUEST, ANSWER, JOURNEY]);
    assert.equal(
      blockOrderRefusal("journeys/quote-to-policy.spec.ts", borrowed),
      'The test journeys/quote-to-policy.spec.ts uses blocks not validated yet: customer-self-service/requestQuote, proposed with "A customer requests a quote". Validate the test each was proposed with first, or set it aside.',
    );
  });

  it("is accepted once each test its blocks were proposed with is validated", () => {
    const validated = { ...REQUEST, status: "validated" as const };
    assert.equal(blockOrderRefusal("journeys/quote-to-policy.spec.ts", borrowedBlocks(JOURNEY, [validated, ANSWER, JOURNEY])), undefined);
  });
});

describe("criterion 5: setting aside a test that proposed a block sets aside the tests that use it", () => {
  it("names each test still to review of its design that uses one of its blocks, with that block", () => {
    const corrected = { ...JOURNEY, id: "j2", status: "in_correction" as const };
    const other = { ...JOURNEY, id: "j3", branch: "oqas/design-other" };
    assert.deepEqual(followersOf(REQUEST, [REQUEST, ANSWER, JOURNEY, corrected, other]), [{ id: "j1", block: "customer-self-service/requestQuote" }]);
    assert.deepEqual(followersOf(JOURNEY, [REQUEST, JOURNEY]), []);
  });
});
