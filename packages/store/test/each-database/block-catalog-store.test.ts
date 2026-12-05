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
      inputs: [{ name: "item", type: "string", parameter: 0 }],
      output: "number",
      path: "apps/shop/blocks/cart.ts",
      code: "export function block() {}",
      usedBy: { tests: ["apps/shop/tests/cart.spec.ts"], journeys: [] },
    },
  ],
  anomalies: [{ kind: "duplicate_title", path: "apps/shop/blocks/other.ts", name: "add", title: "Add to the cart" }],
  journeys: [
    {
      path: "journeys/shop/order.spec.ts",
      chain: [
        {
          kind: "block",
          number: 1,
          application: "shop",
          name: "addToCart",
          title: "Add to the cart",
          path: "apps/shop/blocks/cart.ts",
          inputs: [{ name: "item", source: { value: '"hat"' } }],
          outputs: ["count"],
        },
        { kind: "relay", from: "shop", to: "desk", after: 1 },
      ],
      applications: ["shop", "desk"],
      data: [],
    },
  ],
};

describe("the catalogue of the blocks the store keeps", () => {
  it("is none before one is kept, then the one kept last, with when it was read, in place of the one before", async () => {
    assert.equal(await store.current(), undefined);
    await store.keep(CATALOG, "2026-12-04T10:00:00.000Z");
    assert.deepEqual(await store.current(), { ...CATALOG, readAt: "2026-12-04T10:00:00.000Z" });
    await store.keep({ items: [], anomalies: [], journeys: [] }, "2026-12-04T11:00:00.000Z");
    assert.deepEqual(await store.current(), { items: [], anomalies: [], journeys: [], readAt: "2026-12-04T11:00:00.000Z" });
    const rows = await database.database.kysely.selectFrom("block_catalog").select("id").execute();
    assert.equal(rows.length, 1);
  });

  it("gives no journey for a catalogue kept before the journeys were read", async () => {
    await store.keep(CATALOG, "2026-12-04T10:00:00.000Z");
    await database.database.kysely.updateTable("block_catalog").set({ journeys: null }).execute();
    assert.deepEqual((await store.current())?.journeys, []);
  });

  it("keeps each title the blocks of each identifier were kept with, once, and none for a block without one", async () => {
    assert.deepEqual(await store.titles(), new Map());
    const [cart] = CATALOG.items;
    const id = "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40";
    await store.keep({ items: [{ ...cart!, id }], anomalies: [], journeys: [] }, "2026-12-04T10:00:00.000Z");
    await store.keep({ items: [{ ...cart!, id, title: "Put in the cart" }, cart!], anomalies: [], journeys: [] }, "2026-12-04T11:00:00.000Z");
    await store.keep({ items: [{ ...cart!, id, title: "Put in the cart" }], anomalies: [], journeys: [] }, "2026-12-04T12:00:00.000Z");
    assert.deepEqual(await store.titles(), new Map([[id, ["Add to the cart", "Put in the cart"]]]));
  });
});
