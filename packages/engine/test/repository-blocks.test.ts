import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vitest";
import type { OqasConfig } from "@open-qa-stack/domain";
import { RepositoryBlocks } from "../src/index.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryBlockCatalogStore } from "./support/memory-block-catalog-store.ts";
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
    "journeys/order.spec.ts": 'import { addToCart } from "../suites/shop/actions/cart.ts";\nconst count = await addToCart("hat");\n',
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** The catalogue of the blocks of a repository, kept in memory, with the executions given, read at the date given. */
function blocksOf(
  root: string | undefined,
  configuration: MemoryConfigurationStore,
  executions = new MemoryExecutionStore(),
  catalogs = new MemoryBlockCatalogStore(),
) {
  return new RepositoryBlocks({ repository: root, configuration, executions, catalogs, now: () => new Date("2026-12-04T10:00:00.000Z") });
}

describe("the catalogue of the blocks of the test repository", () => {
  it("is read under the folders of the configuration in force, and says when", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    assert.deepEqual(await blocksOf(repository(), configuration).catalog(), {
      items: [
        {
          application: "shop",
          name: "addToCart",
          title: "Add to the cart",
          signature: "(item: string) => Promise<number>",
          inputs: [{ name: "item", type: "string", parameter: 0 }],
          output: "number",
          description: "Adds an item to the cart.",
          path: "suites/shop/actions/cart.ts",
          code: 'export const addToCart = (item: string) => test.step("Add to the cart", async () => item.length);',
          usedBy: { tests: ["suites/shop/tests/cart.spec.ts"], journeys: ["journeys/order.spec.ts"] },
        },
      ],
      anomalies: [],
      journeys: [
        {
          path: "journeys/order.spec.ts",
          chain: [
            {
              kind: "block",
              number: 1,
              application: "shop",
              name: "addToCart",
              title: "Add to the cart",
              path: "suites/shop/actions/cart.ts",
              inputs: [{ name: "item", source: { value: '"hat"' } }],
              outputs: ["count"],
            },
          ],
          applications: ["shop"],
          data: [],
        },
      ],
      readAt: "2026-12-04T10:00:00.000Z",
    });
  });

  it("is empty without a repository or without a revision in force", async () => {
    const configuration = new MemoryConfigurationStore();
    assert.deepEqual(await blocksOf(repository(), configuration).catalog(), { items: [], anomalies: [], journeys: [], readAt: "2026-12-04T10:00:00.000Z" });
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    assert.deepEqual(await blocksOf(undefined, configuration).catalog(), { items: [], anomalies: [], journeys: [], readAt: "2026-12-04T10:00:00.000Z" });
  });

  it("gives each block how its step ended in the latest execution kept that ran it, without reading a report", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    const executions = new MemoryExecutionStore();
    const kept = (id: string, ranAt: string, result: "passed" | "failed") =>
      executions.add(
        { id, origin: "design", ranAt, report: `.oqas/runs/${id}/report.json`, results: [] },
        { steps: [{ title: "Add to the cart", result }], views: [] },
      );
    const blocks = blocksOf(repository(), configuration, executions);
    assert.equal((await blocks.catalog()).items[0]?.state, undefined);
    await kept("e1", "2026-12-03T10:00:00.000Z", "failed");
    await kept("e2", "2026-12-04T10:00:00.000Z", "passed");
    await executions.add({ id: "e3", origin: "design", ranAt: "2026-12-05T10:00:00.000Z", report: "r.json", results: [] });
    assert.deepEqual((await blocks.catalog()).items[0]?.state, { result: "passed", execution: "e2", ranAt: "2026-12-04T10:00:00.000Z" });
  });

  it("is kept once read, and read again from the files only when it is refreshed", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    const root = repository();
    const catalogs = new MemoryBlockCatalogStore();
    const blocks = blocksOf(root, configuration, new MemoryExecutionStore(), catalogs);
    assert.equal((await blocks.catalog()).items.length, 1);
    assert.equal(catalogs.readAt, "2026-12-04T10:00:00.000Z");
    // A block written since is not read while the catalogue is not refreshed.
    writeFileSync(
      join(root, "suites/shop/actions/search.ts"),
      'declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };\nexport const search = () => test.step("Search", async () => 1);\n',
    );
    assert.equal((await blocks.catalog()).items.length, 1);
    assert.deepEqual(
      (await blocks.refresh()).items.map(({ name, state }) => [name, state]),
      [
        ["addToCart", undefined],
        ["search", undefined],
      ],
    );
    assert.equal((await blocks.catalog()).items.length, 2);
  });

  it("keeps the state of a block of an identifier whose title, name and file change", async () => {
    const configuration = new MemoryConfigurationStore();
    await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
    const root = repository();
    const step = (name: string, title: string) =>
      `declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };\n/** @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40 */\nexport const ${name} = () => test.step("${title}", async () => 1);\n`;
    writeFileSync(join(root, "suites/shop/actions/cart.ts"), step("addToCart", "Add to the cart"));
    const executions = new MemoryExecutionStore();
    await executions.add(
      { id: "e1", origin: "design", ranAt: "2026-12-03T10:00:00.000Z", report: "r.json", results: [] },
      { steps: [{ title: "Add to the cart", result: "failed" }], views: [] },
    );
    const blocks = blocksOf(root, configuration, executions);
    await blocks.refresh();
    rmSync(join(root, "suites/shop/actions/cart.ts"));
    writeFileSync(join(root, "suites/shop/actions/basket.ts"), step("putInBasket", "Put in the basket"));
    await blocks.refresh();
    const [block] = (await blocks.catalog()).items;
    assert.deepEqual(
      [block?.id, block?.name, block?.path, block?.state?.execution],
      ["0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40", "putInBasket", "suites/shop/actions/basket.ts", "e1"],
    );
  });
});
