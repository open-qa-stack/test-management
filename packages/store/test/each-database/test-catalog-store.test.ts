import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import type { TestCatalog } from "@open-qa-stack/domain";
import { TestCatalogStore } from "../../src/tests/test-catalog-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: TestCatalogStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new TestCatalogStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

/** The path of the file of the tests of the catalogue. */
const PATH = "apps/shop/tests/cart.spec.ts";

/** A catalogue of one test, with a title another test of its file bears, and its file. */
const CATALOG: TestCatalog = {
  items: [{ path: PATH, title: "cart › adds an item", steps: ["Add the item"], tags: ["@app-shop"], applications: ["shop"] }],
  anomalies: [{ kind: "duplicate", path: PATH, title: "cart › adds an item" }],
  sources: [{ path: PATH, content: 'test("adds an item", async () => {});\n' }],
};

describe("the catalogue of the tests the store keeps", () => {
  it("is none before one is kept, then the one kept last, in place of the one before", async () => {
    assert.equal(await store.current(), undefined);
    await store.keep(CATALOG, "2026-12-04T10:00:00.000Z");
    assert.deepEqual(await store.current(), { items: CATALOG.items, anomalies: CATALOG.anomalies });
    await store.keep({ items: [], anomalies: [], sources: [] }, "2026-12-04T11:00:00.000Z");
    assert.deepEqual(await store.current(), { items: [], anomalies: [] });
    const rows = await database.database.kysely.selectFrom("test_catalog").select("id").execute();
    assert.equal(rows.length, 1);
  });

  it("gives the text of a file it kept, and none once a catalogue without it is kept", async () => {
    await store.keep(CATALOG, "2026-12-04T10:00:00.000Z");
    assert.deepEqual(await store.source(PATH), CATALOG.sources[0]);
    assert.equal(await store.source("apps/shop/tests/other.spec.ts"), undefined);
    await store.keep({ ...CATALOG, sources: [] }, "2026-12-04T11:00:00.000Z");
    assert.equal(await store.source(PATH), undefined);
  });
});
