import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vitest";
import type { OqasConfig } from "@open-qa-stack/domain";
import { DesignedTests, PastRuns, RepositoryBlocks, RepositorySync, RepositoryTests } from "../src/index.ts";
import { MemoryBlockCatalogStore } from "./support/memory-block-catalog-store.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";
import { MemoryReviewCatalogStore } from "./support/memory-review-catalog-store.ts";
import { MemoryTestCatalogStore } from "./support/memory-test-catalog-store.ts";
import { MemoryTestStore } from "./support/memory-test-store.ts";

/** A configuration whose applications are in `apps`, and whose state is in `.oqas`. */
const DOCUMENT = {
  formatVersion: 1,
  applications: [{ id: "shop", name: "Shop", type: "api", authentication: { method: "none" }, environments: [{ name: "local" }] }],
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as OqasConfig;

/** A report of one test of the shop whose one step bears the title given. */
const report = (step: string) =>
  JSON.stringify({
    suites: [
      {
        title: "shop/search.spec.ts",
        file: "shop/search.spec.ts",
        specs: [
          {
            title: "Search an order",
            file: "shop/search.spec.ts",
            line: 3,
            tests: [
              { projectName: "shop", status: "expected", expectedStatus: "passed", results: [{ status: "passed", duration: 80, steps: [{ title: step }] }] },
            ],
          },
        ],
      },
    ],
  });

/** A test repository holding the files given, by their paths. */
function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "oqas-repository-sync-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** The resynchronisation of a repository, with the stores it fills. */
async function syncOf(root: string | undefined, executions = new MemoryExecutionStore()) {
  const configuration = new MemoryConfigurationStore();
  await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
  const catalogs = new MemoryBlockCatalogStore();
  const blocks = new RepositoryBlocks({ repository: root, configuration, executions, catalogs });
  const tests = new RepositoryTests({ repository: root, configuration, identities: new MemoryTestStore(), catalogs: new MemoryTestCatalogStore() });
  const designs = new DesignedTests({ repository: root, configuration, catalogs: new MemoryReviewCatalogStore() });
  const sync = new RepositorySync({ repository: root, executions, pastRuns: new PastRuns(root, configuration, executions), blocks, tests, designs });
  return { sync, executions, catalogs, blocks, tests };
}

describe("the resynchronisation of the test repository", () => {
  it("takes the past runs, gives the executions kept without steps those of their report, and reads the catalogue and the tests again", async () => {
    const root = repository({
      ".oqas/runs/run-2026-12-01T10-00-00-000Z/report.json": report("Search the orders"),
      ".oqas/old/report.json": report("Search the orders"),
      "apps/shop/blocks/search.ts":
        'declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };\nexport const search = () => test.step("Search the orders", async () => 1);\n',
      "apps/shop/orders.spec.ts": 'test("The orders", async () => {});\n',
    });
    const executions = new MemoryExecutionStore();
    // Kept before the steps were: one whose report holds steps, one whose report is gone.
    await executions.add({ id: "old", origin: "design", ranAt: "2026-11-30T10:00:00.000Z", report: ".oqas/old/report.json", results: [] });
    await executions.add({ id: "gone", origin: "design", ranAt: "2026-11-30T11:00:00.000Z", report: ".oqas/gone/report.json", results: [] });
    const { sync, blocks } = await syncOf(root, executions);
    assert.deepEqual(await sync.sync(), { runs: 1, executions: 1, blocks: 1, tests: 1 });
    assert.deepEqual(
      (await blocks.catalog()).items.map(({ name, state }) => [name, state?.execution]),
      [["search", "run-2026-12-01T10-00-00-000Z"]],
    );
    // Once in step, it brings nothing more but the catalogue and the tests.
    assert.deepEqual(await sync.sync(), { runs: 0, executions: 0, blocks: 1, tests: 1 });
  });

  it("reads no report for a host without a test repository", async () => {
    const executions = new MemoryExecutionStore();
    await executions.add({ id: "old", origin: "design", ranAt: "2026-11-30T10:00:00.000Z", report: ".oqas/old/report.json", results: [] });
    const { sync } = await syncOf(undefined, executions);
    assert.deepEqual(await sync.sync(), { runs: 0, executions: 0, blocks: 0, tests: 0 });
  });
});
