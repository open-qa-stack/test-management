import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { withBlockIds } from "../src/source-code/block-ids.ts";

const ID = "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40";

/** Gives the identifiers in their order, each once. */
function ids(): () => string {
  let next = 0;
  return () => `0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a4${next++}`;
}

describe("the identifiers written in a file of blocks", () => {
  it("are written in the comment of each function exported, or in one written for it, the rest kept as it is", async () => {
    const text = `import { test } from "@playwright/test";

/** Opens the orders. */
export const openOrders = () => test.step("Open the orders", async () => {});

/**
 * Reads an order.
 *
 * @param id - The order.
 */
export function readOrder(id: string) {
  return test.step("Read an order", async () => id);
}

// A remark.
export const closeOrder = async function () {
  return test.step("Close an order", async () => {});
};
`;
    assert.equal(
      await withBlockIds(text, ids()),
      `import { test } from "@playwright/test";

/**
 * Opens the orders.
 *
 * @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40
 */
export const openOrders = () => test.step("Open the orders", async () => {});

/**
 * Reads an order.
 *
 * @param id - The order.
 *
 * @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a41
 */
export function readOrder(id: string) {
  return test.step("Read an order", async () => id);
}

// A remark.
/** @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a42 */
export const closeOrder = async function () {
  return test.step("Close an order", async () => {});
};
`,
    );
  });

  it("keeps the identifier a function bears, and writes none for what is no function exported alone", async () => {
    const text = `/** @oqas-id ${ID} */
export const openOrders = () => 1;

/**
 * Reads an order.
 * @oqas-id ${ID}
 */
export function readOrder() {}

export const a = () => 1, b = () => 2;
export const LIMIT = 3;
export let pending: () => void;
export type Amount = number;
export { openOrders as open };
const local = () => 1;
`;
    assert.equal(await withBlockIds(text, ids()), text);
  });

  it("writes a new identifier in place of a tag that holds none, and keeps a text that does not parse", async () => {
    assert.equal(
      await withBlockIds("  /** @oqas-id later */\n  export function f() {}\n", ids()),
      `  /**\n   * @oqas-id later\n   *\n   * @oqas-id ${ID}\n   */\n  export function f() {}\n`,
    );
    assert.equal(await withBlockIds("export function f( {", ids()), "export function f( {");
  });
});
