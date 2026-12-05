import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { blockSources } from "../src/source-code/block-files.ts";

const LAYOUT = { appsDir: "apps", blocksDir: "blocks", journeysDir: "journeys" };

/** The fixtures the blocks import, as a repository declares them for the compiler. */
const PLAYWRIGHT = `export interface Page { goto(url: string): Promise<void> }
export interface TestInfo { title: string }
export declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };
`;

const QUOTE = `import { test, type Page } from "../../../fixtures.ts";

/** Requests a quote for an insurance. */
export function requestQuote(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number }): Promise<string> {
  return test.step("Request a quote", async () => {
    await page.goto("/quote");
    return \`\${type}-\${deductible}\`;
  });
}

export const signIn = async (page: Page, user: string) => await test.step(\`Sign in\`, async () => { await page.goto(user); });

export const openPolicy = function (page: Page, { id: policy }: { id: number }) {
  page.goto("/");
  return test.step("Open a policy", async () => policy);
};

export function formatAmount(amount: number): string {
  return amount.toFixed(2);
}

export function untitled(page: Page, title: string) {
  return test.step(title, async () => {});
}

export function other(page: Page) {
  return page.goto("/");
}

export function declared(page: Page): Promise<void>;
export function declared(page: Page) {
  return test.run("x");
}

export const LIMIT = 3;
export const typed = (page: Page) => describe.step("Not a test", async () => {});
`;

const CORNERS = `import { test } from "../../../fixtures.ts";
import "./quote.ts";
import { bad } from "../tests/quote.spec.ts";

export function plain() {}
export function stepless() { return; }
export const call = () => run();
export const named = () => steps.step("x");
export const loose = ({ a }: any) => test.step("Loose", async () => a);
export class Basket {}
export type Amount = number;
const where = "x";
void import(where);
`;

const roots: string[] = [];

/** A test repository with these files, each by its path from the root. */
async function repository(files: Readonly<Record<string, string>>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "oqas-blocks-"));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

describe("the files of the blocks", () => {
  it("gives each function a blocks folder exports with its step, its inputs, its output and its description", async () => {
    const root = await repository({
      "fixtures.ts": PLAYWRIGHT,
      "apps/customer-self-service/blocks/quote.ts": QUOTE,
      "apps/customer-self-service/blocks/types.d.ts": "export type X = number;",
    });
    const { files } = await blockSources(root, LAYOUT);
    expect(files).toEqual([
      {
        path: "apps/customer-self-service/blocks/quote.ts",
        application: "customer-self-service",
        imports: ["../../../fixtures.ts"],
        functions: [
          {
            name: "requestQuote",
            title: "Request a quote",
            signature: '(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number; }) => Promise<string>',
            inputs: [
              { name: "type", type: '"car" | "home"', parameter: 1, destructured: true },
              { name: "deductible", type: "number", parameter: 1, destructured: true },
            ],
            output: "string",
            description: "Requests a quote for an insurance.",
            code: QUOTE.slice(QUOTE.indexOf("export function requestQuote"), QUOTE.indexOf("\n\nexport const signIn")),
          },
          {
            name: "signIn",
            title: "Sign in",
            signature: "(page: Page, user: string) => Promise<void>",
            inputs: [{ name: "user", type: "string", parameter: 1 }],
            code: "export const signIn = async (page: Page, user: string) => await test.step(`Sign in`, async () => { await page.goto(user); });",
          },
          {
            name: "openPolicy",
            title: "Open a policy",
            signature: "(page: Page, { id: policy }: { id: number; }) => Promise<number>",
            inputs: [{ name: "id", type: "number", parameter: 1, destructured: true }],
            output: "number",
            code: 'export const openPolicy = function (page: Page, { id: policy }: { id: number }) {\n  page.goto("/");\n  return test.step("Open a policy", async () => policy);\n};',
          },
          {
            name: "formatAmount",
            signature: "(amount: number) => string",
            inputs: [{ name: "amount", type: "number", parameter: 0 }],
            output: "string",
            code: expect.any(String),
          },
          {
            name: "untitled",
            signature: "(page: Page, title: string) => Promise<void>",
            inputs: [{ name: "title", type: "string", parameter: 1 }],
            code: expect.any(String),
          },
          { name: "other", signature: "(page: Page) => Promise<void>", inputs: [], code: expect.any(String) },
          { name: "declared", signature: "(page: Page) => Promise<void>", inputs: [], code: expect.any(String) },
          { name: "typed", signature: "(page: Page) => any", inputs: [], output: "any", code: expect.any(String) },
        ],
      },
    ]);
  });

  it("gives a block the titles of the steps its step calls, in order, without those they call in turn", async () => {
    const root = await repository({
      "fixtures.ts": PLAYWRIGHT,
      "apps/shop/blocks/order.ts": `import { test, type Page } from "../../../fixtures.ts";

export function placeOrder(page: Page, item: string) {
  return test.step("Place an order", async () => {
    await test.step("Open the shop", async () => {
      await test.step("Accept the cookies", async () => {});
    });
    for (const _ of [item]) await test.step(\`Add \${item}\`, async () => {});
    if (item !== "") await test.step(\`Pay\`, async () => {});
    return test.step("Read the number", async () => 1);
  });
}

export const empty = (page: Page) => test.step("Nothing inside", async () => {});
export const bare = (page: Page) => test.step("No body");
`,
    });
    const [file] = (await blockSources(root, LAYOUT)).files;
    assert.deepEqual(
      file?.functions.map(({ name, steps }) => [name, steps]),
      [
        ["placeOrder", ["Open the shop", "Pay", "Read the number"]],
        ["empty", undefined],
        ["bare", undefined],
      ],
    );
  });

  it("reads the identifier a block bears as the tag @oqas-id of its documentation comment, a UUID", async () => {
    const root = await repository({
      "fixtures.ts": PLAYWRIGHT,
      "apps/customer-self-service/blocks/ids.ts": `import { test, type Page } from "../../../fixtures.ts";

/**
 * Requests a quote.
 *
 * @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40
 */
export const requestQuote = (page: Page) => test.step("Request a quote", async () => {});

/** @oqas-id not-a-uuid */
export const signIn = (page: Page) => test.step("Sign in", async () => {});

/** @oqas-id */
export const signOut = (page: Page) => test.step("Sign out", async () => {});
`,
    });
    const { files } = await blockSources(root, LAYOUT);
    assert.deepEqual(
      files[0]!.functions.map(({ name, id, description }) => ({ name, id, description })),
      [
        { name: "requestQuote", id: "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40", description: "Requests a quote." },
        { name: "signIn", id: undefined, description: undefined },
        { name: "signOut", id: undefined, description: undefined },
      ],
    );
  });

  it("finds no step in a body that does not return one, and reads what a block file imports", async () => {
    const root = await repository({ "fixtures.ts": PLAYWRIGHT, "apps/shop/blocks/corners.ts": CORNERS, "apps/shop/blocks/script.ts": "const x = 1;" });
    const [file, script] = (await blockSources(root, LAYOUT)).files;
    assert.deepEqual(script?.functions, []);
    assert.deepEqual(file?.imports, ["../../../fixtures.ts", "./quote.ts", "../tests/quote.spec.ts"]);
    assert.deepEqual(
      file?.functions.map(({ name, title, inputs }) => [name, title, inputs]),
      [
        ["plain", undefined, []],
        ["stepless", undefined, []],
        ["call", undefined, []],
        ["named", undefined, []],
        ["loose", "Loose", [{ name: "a", type: "any", parameter: 0, destructured: true }]],
      ],
    );
  });

  it("names a block file with a syntax error as one that cannot be read, without the compiler", async () => {
    const root = await repository({ "apps/shop/blocks/broken.ts": "export function (" });
    assert.deepEqual((await blockSources(root, LAYOUT)).files, [
      { path: "apps/shop/blocks/broken.ts", application: "shop", functions: [], imports: [], unreadable: true },
    ]);
  });

  it("reads what the tests and the journeys import, a file of tests in a blocks folder not counting as a block", async () => {
    const root = await repository({
      "apps/bank/README.md": "",
      "apps/shop/README.md": "",
      "apps/shop/blocks/cart.spec.ts": "",
      "apps/shop/tests/node_modules/x.spec.ts": "",
      "apps/shop/tests/cart/add.spec.ts": 'import { addToCart } from "../../blocks/cart.ts";',
      "apps/shop/tests/cart/broken.spec.ts": "import {",
      "journeys/order.spec.ts": 'import { addToCart } from "../apps/shop/blocks/cart.ts";',
    });
    assert.deepEqual(await blockSources(root, LAYOUT), {
      files: [],
      importers: [
        { path: "apps/shop/blocks/cart.spec.ts", kind: "test", imports: [] },
        { path: "apps/shop/tests/cart/add.spec.ts", kind: "test", imports: ["../../blocks/cart.ts"] },
        { path: "apps/shop/tests/cart/broken.spec.ts", kind: "test", imports: [] },
        { path: "journeys/order.spec.ts", kind: "journey", imports: ["../apps/shop/blocks/cart.ts"] },
      ],
      journeys: [{ path: "journeys/order.spec.ts", code: [] }],
      tests: [
        { path: "apps/shop/blocks/cart.spec.ts", code: [] },
        { path: "apps/shop/tests/cart/add.spec.ts", code: [] },
        { path: "apps/shop/tests/cart/broken.spec.ts", code: undefined },
      ],
    });
  });

  it("gives nothing for a repository without applications", async () => {
    assert.deepEqual(await blockSources(await repository({}), LAYOUT), { files: [], importers: [], journeys: [], tests: [] });
  });
});
