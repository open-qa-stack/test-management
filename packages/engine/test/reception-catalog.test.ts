import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { RepositoryTestList, TestSource } from "@open-qa-stack/domain";
import { receptionCatalog } from "../src/sessions/reception-catalog.ts";

const LISTED: RepositoryTestList = {
  items: [{ path: "apps/shop/tests/list.spec.ts", title: "List the orders", steps: [], tags: [], applications: ["shop"] }],
  anomalies: [],
};

/** A store of the catalogue that holds the given list, and the file of its one test. */
const store = (list: RepositoryTestList | undefined) => ({
  current: async () => list,
  source: async (path: string): Promise<TestSource | undefined> => (path === "apps/shop/tests/list.spec.ts" ? { path, content: "test('List')" } : undefined),
});

describe("the tests the receptionist of a session reads", () => {
  it("are those the instance keeps, with the text of their files", async () => {
    const catalog = receptionCatalog(store(LISTED));
    assert.deepEqual(await catalog.tests(), LISTED.items);
    assert.equal(await catalog.source("apps/shop/tests/list.spec.ts"), "test('List')");
    assert.equal(await catalog.source("apps/shop/tests/none.spec.ts"), undefined);
  });

  it("are none while the repository was never read", async () => {
    assert.deepEqual(await receptionCatalog(store(undefined)).tests(), []);
  });
});
