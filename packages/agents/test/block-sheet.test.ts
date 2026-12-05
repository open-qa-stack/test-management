import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Block } from "@open-qa-stack/domain";
import { blockSheet } from "../src/designer/block-sheet.ts";
import { reusedBlocks } from "../src/designer/reused-blocks.ts";

/** A block of an application, in its blocks folder. */
const block = (application: string, name: string, description?: string): Block => ({
  application,
  name,
  title: `Title of ${name}`,
  signature: "(page: Page, id: number) => Promise<string>",
  inputs: [{ name: "id", type: "number", parameter: 1 }],
  output: "string",
  ...(description === undefined ? {} : { description }),
  path: `apps/${application}/blocks/${name}.ts`,
  code: "export function block() {}",
  usedBy: { tests: [], journeys: [] },
});

const BLOCKS = [block("shop", "openOrder", "Opens an order."), block("desk", "answerQuote"), block("ledger", "postEntry")];

describe("the blocks the sheet of a scenario tells", () => {
  it("are those of the applications it acts on, each with how a test calls it, its step and the module to import", () => {
    assert.deepEqual(blockSheet("apps/shop/tests/orders/listing/follow.spec.ts", ["shop", "desk"], BLOCKS), [
      "Blocks of these applications: a step that does what one does imports it and calls it, rather than write its actions again.",
      '- openOrder(page: Page, id: number) => Promise<string>, step "Title of openOrder", from "../../../blocks/openOrder.ts": Opens an order.',
      '- answerQuote(page: Page, id: number) => Promise<string>, step "Title of answerQuote", from "../../../../desk/blocks/answerQuote.ts"',
    ]);
  });

  it("tell the blocks each needs before it, whose outputs give its inputs", () => {
    const requires = [
      { application: "shop", name: "signIn", title: "Sign in", path: "apps/shop/blocks/signIn.ts", input: "session", data: "session" },
      { application: "shop", name: "openCart", title: "Open the cart", path: "apps/shop/blocks/openCart.ts", input: "id", data: "cartId" },
    ];
    assert.match(
      blockSheet("apps/shop/tests/a.spec.ts", ["shop"], [{ ...BLOCKS[0]!, requires }])[1]!,
      /Opens an order\. \(needs before it: signIn, whose output gives session; openCart, whose output gives id\)$/,
    );
  });

  it("are none when no application of the scenario has a block", () => {
    assert.deepEqual(blockSheet("apps/crm/tests/a.spec.ts", ["crm"], BLOCKS), []);
  });

  it("import a block next to the test from its own folder", () => {
    assert.match(blockSheet("apps/shop/blocks/a.spec.ts", ["shop"], BLOCKS)[1]!, /from "\.\/openOrder\.ts"/);
  });
});

describe("the blocks a test reuses", () => {
  it("are those of the files of blocks it imports, by their application and their name", async () => {
    const content =
      'import { test } from "../../../../shared/fixtures.ts";\nimport { openOrder } from "../../../blocks/openOrder.ts";\nconst where = "x";\nvoid import(where);\n';
    assert.deepEqual(await reusedBlocks("apps/shop/tests/orders/listing/follow.spec.ts", content, BLOCKS), ["shop/openOrder"]);
  });

  it("are none for a text that does not parse", async () => {
    assert.deepEqual(await reusedBlocks("apps/shop/tests/a.spec.ts", "import {", BLOCKS), []);
  });
});
