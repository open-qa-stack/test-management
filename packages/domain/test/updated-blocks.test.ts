import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Block } from "../src/blocks/block.ts";
import { updatedBlocks } from "../src/test-review/updated-blocks.ts";

/** A block of the file given, used by the tests and journeys given. */
const block = (path: string, name: string, tests: string[], journeys: string[] = []): Block => ({
  application: path.split("/")[1]!,
  name,
  title: name,
  signature: "() => Promise<void>",
  inputs: [],
  path,
  code: "",
  usedBy: { tests, journeys },
});

describe("the files of blocks an update changes", () => {
  it("are those of its files the catalogue holds blocks of, each with how many tests and journeys use its blocks, each once", () => {
    const items = [
      block("apps/shop/blocks/orders.ts", "openOrders", ["a.spec.ts", "b.spec.ts"], ["j.spec.ts"]),
      block("apps/desk/blocks/tickets.ts", "openTicket", []),
      block("apps/shop/blocks/orders.ts", "closeOrders", ["b.spec.ts"], ["j.spec.ts"]),
    ];
    assert.deepEqual(updatedBlocks(["apps/shop/pages/orders-page.ts", "apps/desk/blocks/tickets.ts", "apps/shop/blocks/orders.ts"], { items }), [
      { path: "apps/desk/blocks/tickets.ts", application: "desk", names: ["openTicket"], tests: 0 },
      { path: "apps/shop/blocks/orders.ts", application: "shop", names: ["openOrders", "closeOrders"], tests: 3 },
    ]);
  });

  it("are none before a catalogue was read", () => {
    assert.deepEqual(updatedBlocks(["apps/shop/blocks/orders.ts"], undefined), []);
  });
});
