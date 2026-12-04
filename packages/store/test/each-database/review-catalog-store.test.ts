import assert from "node:assert/strict";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import type { DesignedProposal } from "@open-qa-stack/domain";
import { ReviewCatalogStore } from "../../src/reviews/review-catalog-store.ts";
import { engineUnderTest } from "../support/database-engine.ts";
import { SessionDatabase } from "../support/session-database.ts";

let database: SessionDatabase;
let store: ReviewCatalogStore;
beforeAll(async () => {
  database = await SessionDatabase.create(engineUnderTest());
  store = new ReviewCatalogStore(database.database);
});
beforeEach(() => database.clear());
afterAll(() => database.drop());

/** A test a design wrote, with its file and a page object it relies on. */
const PROPOSAL: DesignedProposal = {
  id: "3f0c2b9e-8d4a-4f1e-9b7a-2c5d6e7f8a90",
  path: "apps/shop/tests/orders/open-order.spec.ts",
  title: "An order opens",
  application: "shop",
  domain: "orders",
  feature: "detail",
  level: "functional",
  kind: "functional",
  branch: "oqas/design-2026-12-04",
  designedAt: "2026-12-04T10:00:00.000Z",
  verdict: "passed",
  runs: 1,
  reviewed: true,
  remarkCount: 1,
  intent: "An order opens from the list.",
  sources: [{ source: "shop", item: "/orders" }],
  steps: [{ action: "Open the order", expects: ["Its detail shows"] }],
  reason: "It passed.",
  remarks: [{ about: "code", where: "line 3", what: "A wait by time.", rule: "no-wait" }],
  files: [{ path: "apps/shop/tests/orders/open-order.spec.ts", content: 'test("An order opens", async () => {});\n', added: 1 }],
  base: "0a1b2c3",
  support: ["apps/shop/pages/orders-page.ts"],
};

describe("the tests the designs wrote the store keeps", () => {
  it("are none before a reading is kept, then those kept last, in place of those before", async () => {
    assert.equal(await store.current(), undefined);
    await store.keep([PROPOSAL], "2026-12-04T10:00:00.000Z");
    assert.deepEqual(await store.current(), [PROPOSAL]);
    await store.keep([], "2026-12-04T11:00:00.000Z");
    assert.deepEqual(await store.current(), []);
    const rows = await database.database.kysely.selectFrom("review_catalog").select("id").execute();
    assert.equal(rows.length, 1);
  });
});
