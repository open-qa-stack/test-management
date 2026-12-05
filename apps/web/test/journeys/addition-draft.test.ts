import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { additionOf, blocksMatching, emptyDraft, givenSource, noBlockKey, placedAt, ranksOf, sourceKey, withBlock } from "../../src/journeys/addition-draft.ts";
import { CATALOG, OPEN_POLICY, REQUEST_QUOTE, SIGN_IN } from "../blocks/blocks-fixture.ts";
import { JOURNEY } from "./journey-fixture.ts";

/** A block that takes the request of a quote and a customer. */
const ANSWER = {
  ...OPEN_POLICY,
  inputs: [
    { name: "quote", type: "string", parameter: 1 },
    { name: "customer", type: "Customer", parameter: 2 },
  ],
};

describe("a block added to a journey, as the panel holds it", () => {
  it("starts without a block, after the last block, or at the start of a journey without one", () => {
    assert.deepEqual(emptyDraft(JOURNEY), { position: 4, sources: {}, lost: [], check: "" });
    assert.equal(emptyDraft({ chain: [] }).position, 0);
  });

  it("keys each source apart", () => {
    assert.deepEqual([sourceKey({ block: 2, data: "quoteRequestId" }), sourceKey({ data: "customers.max" })], ["2:quoteRequestId", ":customers.max"]);
  });

  it("is whole once a block, a source for each of its inputs and what to verify are given", () => {
    let draft = withBlock(emptyDraft(JOURNEY), ANSWER);
    assert.equal(additionOf({ ...draft, check: "The quote is answered" }), undefined);
    draft = givenSource(draft, "quote", { block: 2, data: "quoteRequestId" });
    draft = givenSource(draft, "customer", { data: "customers.max" });
    assert.equal(additionOf(draft), undefined);
    assert.equal(additionOf({ ...draft, check: "  " }), undefined);
    assert.deepEqual(additionOf({ ...draft, check: "The quote is answered" }), {
      block: ANSWER,
      position: 4,
      inputs: [
        { name: "quote", source: { block: 2, data: "quoteRequestId" } },
        { name: "customer", source: { data: "customers.max" } },
      ],
      check: "The quote is answered",
    });
    assert.equal(additionOf({ ...emptyDraft(JOURNEY), check: "Anything" }), undefined);
  });

  it("takes back the sources a new position no longer offers, and asks for them again until they are given", () => {
    const given = givenSource(givenSource(withBlock(emptyDraft(JOURNEY), ANSWER), "quote", { block: 2, data: "quoteRequestId" }), "customer", {
      data: "customers.max",
    });
    const moved = placedAt(given, JOURNEY, 1);
    assert.deepEqual([moved.position, moved.sources, moved.lost], [1, { customer: { data: "customers.max" } }, ["quote"]]);
    const back = givenSource(moved, "quote", { data: "customers.max" });
    assert.deepEqual([back.sources["quote"], back.lost], [{ data: "customers.max" }, []]);
    assert.deepEqual(givenSource(back, "quote", undefined).sources, { customer: { data: "customers.max" } });
  });

  it("forgets what was given when another block is chosen", () => {
    const given = givenSource(withBlock(emptyDraft(JOURNEY), ANSWER), "quote", { block: 2, data: "quoteRequestId" });
    assert.deepEqual(withBlock({ ...given, lost: ["customer"] }, SIGN_IN), { ...given, block: SIGN_IN, sources: {}, lost: [] });
  });

  it("tells the places a block already holds in the journey", () => {
    assert.deepEqual([ranksOf(JOURNEY, SIGN_IN), ranksOf(JOURNEY, REQUEST_QUOTE), ranksOf(JOURNEY, OPEN_POLICY)], [[1], [2], []]);
  });

  it("narrows the catalogue to the words searched in a title, a name or an application", () => {
    assert.deepEqual(blocksMatching(CATALOG.items, " ").length, 3);
    assert.deepEqual(blocksMatching(CATALOG.items, "QUOTE"), [REQUEST_QUOTE]);
    assert.deepEqual(blocksMatching(CATALOG.items, "signin"), [SIGN_IN]);
    assert.deepEqual(blocksMatching(CATALOG.items, "policy-man"), [OPEN_POLICY]);
  });

  it("tells an empty catalogue from a search that finds nothing", () => {
    assert.deepEqual([noBlockKey([]), noBlockKey(CATALOG.items)], ["journey.add.empty", "journey.add.none"]);
  });
});
