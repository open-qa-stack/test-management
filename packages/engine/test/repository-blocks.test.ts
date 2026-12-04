import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vitest";
import type { OqasConfig } from "@open-qa-stack/domain";
import { RepositoryBlocks } from "../src/index.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";

/** A configuration whose applications are in the folder `suites`, their blocks in `actions`. */
const DOCUMENT = {
  formatVersion: 1,
  applications: [{ id: "shop", name: "Shop", type: "api", authentication: { method: "none" }, environments: [{ name: "local" }] }],
  repository: { appsDir: "suites", blocksDir: "actions" },
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as OqasConfig;

/** A test repository with a block of the shop, a test that imports it and a journey that does too. */
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), "oqas-repository-blocks-"));
  const files = {
    "suites/shop/actions/cart.ts":
      'declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };\n/** Adds an item to the cart. */\nexport const addToCart = (item: string) => test.step("Add to the cart", async () => item.length);\n',
    "suites/shop/tests/cart.spec.ts": 'import { addToCart } from "../actions/cart.ts";\n',
    "journeys/order.spec.ts": 'import { addToCart } from "../suites/shop/actions/cart.ts";\n',
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

describe("the catalogue of the blocks of the test repository", () => {
  it("is read under the folders of the configuration in force", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    assert.deepEqual(await new RepositoryBlocks(repository(), configuration).catalog(), {
      items: [
        {
          application: "shop",
          name: "addToCart",
          title: "Add to the cart",
          signature: "(item: string) => Promise<number>",
          inputs: [{ name: "item", type: "string" }],
          output: "number",
          description: "Adds an item to the cart.",
          path: "suites/shop/actions/cart.ts",
          usedBy: { tests: ["suites/shop/tests/cart.spec.ts"], journeys: ["journeys/order.spec.ts"] },
        },
      ],
      anomalies: [],
    });
  });

  it("is empty without a repository or without a revision in force", async () => {
    const configuration = new MemoryConfigurationStore();
    assert.deepEqual(await new RepositoryBlocks(repository(), configuration).catalog(), { items: [], anomalies: [] });
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    assert.deepEqual(await new RepositoryBlocks(undefined, configuration).catalog(), { items: [], anomalies: [] });
  });

  it("gives each block how its step ended in the latest execution kept that ran it, without reading a report", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    const executions = new MemoryExecutionStore();
    const kept = (id: string, ranAt: string, result: "passed" | "failed") =>
      executions.add({ id, origin: "design", ranAt, report: `.oqas/runs/${id}/report.json`, results: [] }, [{ title: "Add to the cart", result }]);
    const blocks = new RepositoryBlocks(repository(), configuration, executions);
    assert.equal((await blocks.catalog()).items[0]?.state, undefined);
    await kept("e1", "2026-12-03T10:00:00.000Z", "failed");
    await kept("e2", "2026-12-04T10:00:00.000Z", "passed");
    await executions.add({ id: "e3", origin: "design", ranAt: "2026-12-05T10:00:00.000Z", report: "r.json", results: [] });
    assert.deepEqual((await blocks.catalog()).items[0]?.state, { result: "passed", execution: "e2", ranAt: "2026-12-04T10:00:00.000Z" });
  });
});
