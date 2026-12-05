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
  code: "export function block() {}",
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
  journeys: [],
};
const ID = "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40";
const OTHER = "5d2a9e1f-7c3b-4a8e-b6d0-1f9e2c4a7b35";
const FAILED: BlockState = { result: "failed", execution: "e2", ranAt: "2026-12-04T10:00:00.000Z" };

describe("the state of a block", () => {
  it("is the latest result of the title of its step", () => {
    const latest = new Map([["Open the orders", FAILED]]);
    assert.deepEqual(
      blockStates({ items: [OPEN, READ], anomalies: [], journeys: [] }, latest).map((stated) => stated.state),
      [FAILED, undefined],
    );
    // A block without a state is given as it is.
    assert.equal(blockStates({ items: [READ], anomalies: [], journeys: [] }, latest)[0], READ);
  });

  it("is none for a block whose title another bears, which is no title to ask for", () => {
    assert.deepEqual(
      blockStates(TWINS, new Map([["Open the orders", FAILED]])).map((stated) => stated.state),
      [undefined, undefined, undefined],
    );
    assert.deepEqual(stateTitles(TWINS), ["Read an order"]);
    assert.deepEqual(stateTitles({ items: [OPEN, READ, { ...READ, application: "desk" }], anomalies: [], journeys: [] }), ["Open the orders", "Read an order"]);
  });

  it("follows a block of an identifier under the titles it was kept with before, the latest result telling", () => {
    const renamed = { ...OPEN, id: ID, title: "Show the orders" };
    const titles = new Map([[ID, ["Open the orders", "List the orders", "Show the orders"]]]);
    const catalog = { items: [renamed, READ], anomalies: [], journeys: [] };
    assert.deepEqual(stateTitles(catalog, titles), ["Show the orders", "Open the orders", "List the orders", "Read an order"]);
    const passed: BlockState = { result: "passed", execution: "e1", ranAt: "2026-12-03T10:00:00.000Z" };
    assert.deepEqual(
      blockStates(
        catalog,
        new Map([
          ["Open the orders", FAILED],
          ["List the orders", passed],
        ]),
        titles,
      )[0]?.state,
      FAILED,
    );
    // On a tie, the result of its current title tells.
    const tied: BlockState = { ...FAILED, result: "passed", execution: "e3" };
    assert.deepEqual(
      blockStates(
        catalog,
        new Map([
          ["Open the orders", FAILED],
          ["Show the orders", tied],
        ]),
        titles,
      )[0]?.state,
      tied,
    );
  });

  it("does not follow a former title another block bears now, or that another identifier was kept with too", () => {
    const renamed = { ...OPEN, id: ID, title: "Show the orders" };
    const titles = new Map([
      [ID, ["Read an order", "List the orders", "Show the orders"]],
      [OTHER, ["List the orders"]],
    ]);
    const catalog = { items: [renamed, READ], anomalies: [], journeys: [] };
    assert.deepEqual(stateTitles(catalog, titles), ["Show the orders", "Read an order"]);
    assert.deepEqual(
      blockStates(
        catalog,
        new Map([
          ["Read an order", FAILED],
          ["List the orders", FAILED],
        ]),
        titles,
      ).map((stated) => stated.state),
      [undefined, FAILED],
    );
    // A block of an identifier never kept has its own title only.
    assert.deepEqual(stateTitles({ items: [{ ...READ, id: OTHER }], anomalies: [], journeys: [] }, new Map()), ["Read an order"]);
  });
});
