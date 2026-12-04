import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { blockStates, stateTitles, type Block, type BlockCatalog, type BlockState } from "../src/index.ts";

/** A block of the shop, of the title given. */
const block = (name: string, title: string, path = "apps/shop/blocks/orders.ts"): Block => ({
  application: "shop",
  name,
  title,
  signature: "(page: Page) => Promise<void>",
  inputs: [],
  path,
  usedBy: { tests: [], journeys: [] },
});

const OPEN = block("openOrders", "Open the orders");
const READ = block("readOrder", "Read an order");
const TWIN = block("openOrdersAgain", "Open the orders", "apps/shop/blocks/more.ts");
/** A catalogue where two blocks bear one title. */
const TWINS: BlockCatalog = {
  items: [OPEN, TWIN, READ],
  anomalies: [
    { kind: "duplicate_title", path: OPEN.path, name: OPEN.name, title: OPEN.title },
    { kind: "duplicate_title", path: TWIN.path, name: TWIN.name, title: TWIN.title },
  ],
};
const FAILED: BlockState = { result: "failed", execution: "e2", ranAt: "2026-12-04T10:00:00.000Z" };

describe("the state of a block", () => {
  it("is the latest result of the title of its step", () => {
    const latest = new Map([["Open the orders", FAILED]]);
    assert.deepEqual(
      blockStates({ items: [OPEN, READ], anomalies: [] }, latest).map((stated) => stated.state),
      [FAILED, undefined],
    );
    // A block without a state is given as it is.
    assert.equal(blockStates({ items: [READ], anomalies: [] }, latest)[0], READ);
  });

  it("is none for a block whose title another bears, which is no title to ask for", () => {
    assert.deepEqual(
      blockStates(TWINS, new Map([["Open the orders", FAILED]])).map((stated) => stated.state),
      [undefined, undefined, undefined],
    );
    assert.deepEqual(stateTitles(TWINS), ["Read an order"]);
    assert.deepEqual(stateTitles({ items: [OPEN, READ, { ...READ, application: "desk" }], anomalies: [] }), ["Open the orders", "Read an order"]);
  });
});
