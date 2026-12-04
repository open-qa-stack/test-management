import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import type { BlockCatalog } from "@open-qa-stack/domain";
import { BlockCatalogStore } from "../../src/blocks/block-catalog-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: BlockCatalogStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new BlockCatalogStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

/** A catalogue of one block, with a title another block bears. */
const CATALOG: BlockCatalog = {
  items: [
    {
      application: "shop",
      name: "addToCart",
      title: "Add to the cart",
      signature: "(item: string) => Promise<number>",
      inputs: [{ name: "item", type: "string" }],
      output: "number",
      path: "apps/shop/blocks/cart.ts",
      usedBy: { tests: ["apps/shop/tests/cart.spec.ts"], journeys: [] },
    },
  ],
  anomalies: [{ kind: "duplicate_title", path: "apps/shop/blocks/other.ts", name: "add", title: "Add to the cart" }],
};

describe("the catalogue of the blocks the store keeps", () => {
  it("is none before one is kept, then the one kept last, in place of the one before", async () => {
    assert.equal(await store.current(), undefined);
    await store.keep(CATALOG, "2026-12-04T10:00:00.000Z");
    assert.deepEqual(await store.current(), CATALOG);
    await store.keep({ items: [], anomalies: [] }, "2026-12-04T11:00:00.000Z");
    assert.deepEqual(await store.current(), { items: [], anomalies: [] });
    const rows = await database.database.kysely.selectFrom("block_catalog").select("id").execute();
    assert.equal(rows.length, 1);
  });
});
