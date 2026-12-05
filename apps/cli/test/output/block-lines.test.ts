import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Block } from "@open-qa-stack/domain";
import { blockAnomalyLine, blockLines } from "../../src/output/block-lines.ts";

const BLOCK: Block = {
  application: "shop",
  name: "addToCart",
  title: "Add to the cart",
  signature: "(page: Page) => Promise<void>",
  inputs: [],
  path: "apps/shop/blocks/cart.ts",
  code: "export function block() {}",
  usedBy: { tests: ["a.spec.ts", "b.spec.ts"], journeys: ["c.spec.ts", "d.spec.ts"] },
};

describe("the lines of a block", () => {
  it("count the tests and the journeys that use it in the plural", () => {
    assert.equal(blockLines(BLOCK).at(-2), "  used by 2 tests and 2 journeys");
  });

  it("name only the journeys of a block no test uses", () => {
    assert.equal(blockLines({ ...BLOCK, usedBy: { tests: [], journeys: ["c.spec.ts"] } }).at(-2), "  used by 1 journey");
  });

  it("name the blocks it needs before it, with the input each gives", () => {
    const requires = [
      { application: "shop", name: "signIn", title: "Sign in", path: "apps/shop/blocks/session.ts", input: "session", data: "session" },
      { application: "desk", name: "openOrder", title: "Open an order", path: "apps/desk/blocks/orders.ts", input: "order", data: "orderId" },
    ];
    assert.equal(blockLines({ ...BLOCK, requires })[1], "  needs before it shop/signIn, which gives session; desk/openOrder, which gives order");
  });

  it("say how it last ended, and that it never ran without a state", () => {
    assert.equal(blockLines(BLOCK).at(-1), "  never run");
    assert.equal(
      blockLines({ ...BLOCK, state: { result: "failed", execution: "e7", ranAt: "2026-12-04T10:00:00.000Z" } }).at(-1),
      "  last failed in execution e7 at 2026-12-04T10:00:00.000Z",
    );
  });
});

describe("the line of what the catalogue keeps apart", () => {
  it("tells each kind", () => {
    assert.deepEqual(
      [
        blockAnomalyLine({ kind: "duplicate_title", path: "a.ts", name: "a", title: "Search" }),
        blockAnomalyLine({ kind: "duplicate_id", path: "a.ts", name: "a", id: "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40" }),
        blockAnomalyLine({ kind: "imports_test", path: "a.ts", imported: "../t.spec.ts" }),
        blockAnomalyLine({ kind: "unreadable", path: "a.ts" }),
      ],
      [
        'a.ts: a has the title "Search" another block has: results cannot tell them apart.',
        "a.ts: a bears the identifier @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40 another block bears: it names neither.",
        "a.ts: imports the file of tests ../t.spec.ts: a block is composed by tests, never the reverse.",
        "a.ts: a syntax error keeps it from being read.",
      ],
    );
  });
});
