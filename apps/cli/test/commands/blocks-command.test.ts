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

  it("takes nothing, and nothing of a session", async () => {
    terminal = await Terminal.open([]);
    assert.match((await terminal.oqas(["blocks", "all"])).err, /oqas blocks takes nothing: it lists every block of the test repository\./);
    assert.match((await terminal.oqas(["blocks", "--environment", "local"])).err, /oqas blocks tells the blocks of the test repository: it takes no --brief/);
  });
});
