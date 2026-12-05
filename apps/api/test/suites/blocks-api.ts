import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import { SessionDatabase, type DatabaseEngine } from "@open-qa-stack/store/testing";
import { fixtureConfig } from "@open-qa-stack/testing/fixture-repository";
import { sessionsApi, type TestApi } from "../support/sessions-api.ts";
import type { BlockCatalog, RepositorySyncReport } from "@open-qa-stack/domain/sessions";

/** A block of the shop: a function of its blocks folder that returns its step. */
const CART = [
  "declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };",
  "/** Adds an item to the cart. */",
  'export const addToCart = (item: string) => test.step("Add to the cart", async () => {});',
  "export const total = () => 3;",
  "",
].join("\n");

/**
 * The tests of the route of the catalogue of the blocks over a database, written once for every database the store
 * supports: the configuration in force, which names the folders, is in the database.
 *
 * @param engine - The database to run them on.
 */
export function blocksApiSuite(engine: DatabaseEngine): void {
  let database: SessionDatabase;
  let repository: string;
  let api: TestApi;
  beforeAll(async () => {
    database = await SessionDatabase.create(engine, new Logger("Database"));
  });
  beforeEach(async () => {
    await database.clear();
    repository = mkdtempSync(join(tmpdir(), "oqas-api-blocks-"));
    writeFileSync(join(repository, "oqas.json"), fixtureConfig("http://127.0.0.1:9/v1", "http://127.0.0.1:9/"));
    mkdirSync(join(repository, "apps", "shop", "blocks"), { recursive: true });
    writeFileSync(join(repository, "apps", "shop", "blocks", "cart.ts"), CART);
    mkdirSync(join(repository, "apps", "shop", "tests"), { recursive: true });
    writeFileSync(join(repository, "apps", "shop", "tests", "cart.spec.ts"), 'import { addToCart } from "../blocks/cart.ts";\n');
    api = await sessionsApi({ database: database.url, repository });
  });
  afterEach(async () => {
    await api.close();
    rmSync(repository, { recursive: true, force: true });
  });
  afterAll(() => database.drop());

  describe(`the catalogue of the blocks on ${engine.name}`, () => {
    it("gives the blocks of the repository as their files are now, with what keeps some apart and when they were read", async () => {
      const response = await fetch(`${api.url}/blocks`);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const catalog = (await response.json()) as BlockCatalog;
      assert.match(catalog.readAt ?? "", /^\d{4}-\d\d-\d\dT/);
      assert.deepEqual(catalog, {
        items: [
          {
            application: "shop",
            name: "addToCart",
            title: "Add to the cart",
            signature: "(item: string) => Promise<void>",
            inputs: [{ name: "item", type: "string", parameter: 0 }],
            description: "Adds an item to the cart.",
            path: "apps/shop/blocks/cart.ts",
            code: CART.split("\n")[2],
            usedBy: { tests: ["apps/shop/tests/cart.spec.ts"], journeys: [] },
          },
        ],
        anomalies: [{ kind: "not_a_step", path: "apps/shop/blocks/cart.ts", name: "total" }],
        journeys: [],
        readAt: catalog.readAt,
      });
    });

    it("keeps the catalogue it read, and reads the files again when the test repository is synchronised", async () => {
      writeFileSync(join(repository, "apps", "shop", "blocks", "cart.ts"), CART.replace("export const total = () => 3;\n", ""));
      const names = async () => ((await (await fetch(`${api.url}/blocks`)).json()) as BlockCatalog).items.map(({ name }) => name);
      assert.deepEqual(((await (await fetch(`${api.url}/blocks`)).json()) as BlockCatalog).anomalies.length, 1);
      const response = await fetch(`${api.url}/repository/sync`, { method: "POST" });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()) as RepositorySyncReport, { runs: 0, executions: 0, blocks: 1, tests: 1 });
      assert.deepEqual(((await (await fetch(`${api.url}/blocks`)).json()) as BlockCatalog).anomalies, []);
      assert.deepEqual(await names(), ["addToCart"]);
    });
  });
}
