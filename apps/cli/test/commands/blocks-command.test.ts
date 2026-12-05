import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, it } from "vitest";
import type { BlockCatalog } from "@open-qa-stack/domain";
import { Terminal } from "../support/terminal.ts";

let terminal: Terminal;
afterEach(() => terminal.close());

/** The step of the tests, as the fixtures of a repository declare it for the compiler. */
const STEP = "declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };\n";

/** Writes files in the test repository, each by its path from its root. */
function written(root: string, files: Readonly<Record<string, string>>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

describe("oqas blocks", () => {
  it("says a repository without blocks has none", async () => {
    terminal = await Terminal.open([]);
    const told = await terminal.oqas(["blocks"]);
    assert.deepEqual([told.code, told.out], [0, "The test repository has no block.\n"]);
    written(terminal.root, { "apps/shop/blocks/cart.ts": "export function (" });
    assert.equal((await terminal.oqas(["blocks"])).out, "Kept apart:\n  apps/shop/blocks/cart.ts: a syntax error keeps it from being read.\n");
    written(terminal.root, { "apps/shop/blocks/cart.ts": `${STEP}export const search = () => test.step("Search", async () => {});\n` });
    assert.equal((await terminal.oqas(["blocks"])).out, 'shop  search()  "Search"  apps/shop/blocks/cart.ts\n  used by nothing\n  never run\n');
  });

  it("lists each block with its signature, its title, its description and what uses it, then what is kept apart, as lines or as JSON", async () => {
    terminal = await Terminal.open([]);
    written(terminal.root, {
      "apps/shop/blocks/cart.ts": `${STEP}/** Adds an item to the cart. */\nexport const addToCart = (item: string, count: number) => test.step("Add to the cart", async () => count);\nexport const total = () => 3;\n`,
      "apps/shop/blocks/search.ts": `${STEP}export const search = () => test.step("Search", async () => {});\n`,
      "apps/shop/tests/cart.spec.ts": 'import { addToCart } from "../blocks/cart.ts";\n',
      "journeys/order.spec.ts": 'import { addToCart } from "../apps/shop/blocks/cart.ts";\n',
    });
    const told = await terminal.oqas(["blocks"]);
    assert.equal(told.code, 0, told.err);
    assert.equal(
      told.out,
      [
        'shop  addToCart(item: string, count: number): number  "Add to the cart"  apps/shop/blocks/cart.ts',
        "  Adds an item to the cart.",
        "  used by 1 test and 1 journey",
        "  never run",
        'shop  search()  "Search"  apps/shop/blocks/search.ts',
        "  used by nothing",
        "  never run",
        "Kept apart:",
        "  apps/shop/blocks/cart.ts: total does not return its step, test.step with a written title: it is no block.",
        "",
      ].join("\n"),
    );
    const catalog = JSON.parse((await terminal.oqas(["blocks", "--output", "json"])).out) as BlockCatalog;
    assert.deepEqual(
      catalog.items.map(({ name }) => name),
      ["addToCart", "search"],
    );
  });

  it("takes nothing of a session", async () => {
    terminal = await Terminal.open([]);
    assert.match((await terminal.oqas(["blocks", "--environment", "local"])).err, /oqas blocks tells the blocks of the test repository: it takes no --brief/);
  });
});

describe("oqas blocks <journey>", () => {
  it("tells the blocks and the relays of a journey in order, their inputs and outputs, then the applications it goes through, as lines or as JSON", async () => {
    terminal = await Terminal.open([]);
    written(terminal.root, {
      "apps/shop/blocks/cart.ts": `${STEP}interface Page {}\nexport const addToCart = (page: Page, item: string) => test.step("Add to the cart", async () => 3);\nexport const pay = (page: Page, count: number) => test.step("Pay", async () => {});\n`,
      "journeys/order.spec.ts": [
        'import { addToCart, pay } from "../apps/shop/blocks/cart.ts";',
        'const count = await addToCart(page, "hat");',
        'await test.step("Relay from shop to desk", async () => {});',
        "await pay(page, count);",
        "",
      ].join("\n"),
      "journeys/empty.spec.ts": "",
      "journeys/broken.spec.ts": "await (",
    });
    const told = await terminal.oqas(["blocks", "journeys/order.spec.ts"]);
    assert.equal(told.code, 0, told.err);
    assert.match(
      told.out,
      /^journeys\/order\.spec\.ts {2}never run\n {2}1\. shop {2}addToCart {2}"Add to the cart"\n {5}item ← "hat"\n {5}→ count\n {2}relay shop → desk\n {2}2\. shop {2}pay {2}"Pay"\n {5}count ← block 1\n {2}shop \(/,
    );
    assert.match((await terminal.oqas(["blocks", "journeys/empty.spec.ts"])).out, /^journeys\/empty\.spec\.ts {2}never run\n {2}it calls no block\.\n$/);
    assert.match((await terminal.oqas(["blocks", "journeys/broken.spec.ts"])).out, /a syntax error keeps it from being read\.\n$/);
    const json = JSON.parse((await terminal.oqas(["blocks", "journeys/order.spec.ts", "--output", "json"])).out) as { path: string };
    assert.equal(json.path, "journeys/order.spec.ts");
  });

  it("refuses a path the catalogue holds no journey at, and more than one", async () => {
    terminal = await Terminal.open([]);
    const told = await terminal.oqas(["blocks", "journeys/none.spec.ts"]);
    assert.notEqual(told.code, 0);
    assert.match(told.err, /The catalogue of the blocks holds no journey at journeys\/none\.spec\.ts\./);
    assert.match((await terminal.oqas(["blocks", "a", "b"])).err, /oqas blocks takes the path of a journey at most/);
  });
});
