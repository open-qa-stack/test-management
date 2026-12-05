import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { blockCatalog } from "../src/blocks/block-catalog.ts";
import { importedBlocks, importedModule } from "../src/blocks/imported-blocks.ts";
import type { BlockFile, ExportedFunction } from "../src/blocks/block.ts";

const QUOTE: ExportedFunction = {
  name: "requestQuote",
  title: "Request a quote",
  signature: '(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number; }) => Promise<string>',
  inputs: [
    { name: "type", type: '"car" | "home"', parameter: 1, destructured: true },
    { name: "deductible", type: "number", parameter: 1, destructured: true },
  ],
  output: "string",
  description: "Requests a quote for an insurance.",
  steps: ["Open the form", "Send it"],
  code: 'export function requestQuote(page, { type, deductible }) {\n  return test.step("Request a quote", async () => `${type}-${deductible}`);\n}',
};

const ID = "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40";
const OTHER = "5d2a9e1f-7c3b-4a8e-b6d0-1f9e2c4a7b35";

/** A file of the blocks folder of `customer-self-service`. */
function file(name: string, functions: readonly ExportedFunction[], imports: readonly string[] = []): BlockFile {
  return { path: `apps/customer-self-service/blocks/${name}.ts`, application: "customer-self-service", functions, imports };
}

describe("the catalogue of the blocks", () => {
  it("keeps three functions that return their step as blocks and names the fourth as an anomaly", () => {
    const catalog = blockCatalog(
      [
        file("quote", [
          QUOTE,
          { name: "signIn", title: "Sign in", signature: "(page: Page) => Promise<void>", inputs: [], code: "export function signIn() {}" },
        ]),
        file("policy", [
          { name: "openPolicy", title: "Open a policy", signature: "(page: Page) => Promise<void>", inputs: [], code: "export function openPolicy() {}" },
          {
            name: "formatAmount",
            signature: "(amount: number) => string",
            inputs: [{ name: "amount", type: "number", parameter: 0 }],
            output: "string",
            code: "export function formatAmount() {}",
          },
        ]),
      ],
      [],
    );
    assert.deepEqual(
      catalog.items.map(({ name }) => name),
      ["requestQuote", "signIn", "openPolicy"],
    );
    assert.deepEqual(catalog.anomalies, [{ kind: "not_a_step", path: "apps/customer-self-service/blocks/policy.ts", name: "formatAmount" }]);
  });

  it("gives each block its application, its name, its title, its inputs, its output and its description", () => {
    assert.deepEqual(blockCatalog([file("quote", [QUOTE])], []).items, [
      { application: "customer-self-service", path: "apps/customer-self-service/blocks/quote.ts", ...QUOTE, usedBy: { tests: [], journeys: [] } },
    ]);
  });

  it("gives no output, description nor steps to a block that has none", () => {
    const [block] = blockCatalog(
      [file("quote", [{ name: "signIn", title: "Sign in", signature: "(page: Page) => Promise<void>", inputs: [], code: "export function signIn() {}" }])],
      [],
    ).items;
    assert.equal(block !== undefined && ("output" in block || "description" in block || "steps" in block), false);
  });

  it("names both blocks of one title as anomalies and keeps them", () => {
    const catalog = blockCatalog([file("quote", [QUOTE]), file("again", [{ ...QUOTE, name: "askQuote" }])], []);
    assert.equal(catalog.items.length, 2);
    assert.deepEqual(catalog.anomalies, [
      { kind: "duplicate_title", path: "apps/customer-self-service/blocks/quote.ts", name: "requestQuote", title: "Request a quote" },
      { kind: "duplicate_title", path: "apps/customer-self-service/blocks/again.ts", name: "askQuote", title: "Request a quote" },
    ]);
  });

  it("gives a block the identifier it bears", () => {
    const [block] = blockCatalog([file("quote", [{ ...QUOTE, id: ID }])], []).items;
    assert.equal(block?.id, ID);
  });

  it("names both blocks of one identifier as anomalies and keeps them without it, a third one keeping its own", () => {
    const catalog = blockCatalog(
      [
        file("quote", [{ ...QUOTE, id: ID }]),
        file("again", [{ ...QUOTE, name: "askQuote", title: "Ask a quote", id: ID }]),
        file("policy", [
          {
            name: "openPolicy",
            title: "Open a policy",
            signature: "(page: Page) => Promise<void>",
            inputs: [],
            id: OTHER,
            code: "export function openPolicy() {}",
          },
        ]),
      ],
      [],
    );
    assert.deepEqual(
      catalog.items.map((block) => ("id" in block ? block.id : undefined)),
      [undefined, undefined, OTHER],
    );
    assert.deepEqual(catalog.anomalies, [
      { kind: "duplicate_id", path: "apps/customer-self-service/blocks/quote.ts", name: "requestQuote", id: ID },
      { kind: "duplicate_id", path: "apps/customer-self-service/blocks/again.ts", name: "askQuote", id: ID },
    ]);
  });

  it("lists the two tests and the journey that import a block, apart, and not a test that does not", () => {
    const catalog = blockCatalog(
      [file("quote", [QUOTE])],
      [
        { path: "apps/customer-self-service/tests/quotes/car.spec.ts", kind: "test", imports: ["../../blocks/quote.ts", "@playwright/test"] },
        { path: "apps/customer-self-service/tests/quotes/home.spec.ts", kind: "test", imports: ["../../blocks/quote.js"] },
        { path: "apps/customer-self-service/tests/policies/open.spec.ts", kind: "test", imports: ["../../blocks/policy.ts"] },
        { path: "journeys/claim.spec.ts", kind: "journey", imports: ["../apps/customer-self-service/blocks/quote"] },
      ],
    );
    assert.deepEqual(catalog.items[0]?.usedBy, {
      tests: ["apps/customer-self-service/tests/quotes/car.spec.ts", "apps/customer-self-service/tests/quotes/home.spec.ts"],
      journeys: ["journeys/claim.spec.ts"],
    });
  });

  it("counts an import of the folder of an index file as one of the file", () => {
    const index: BlockFile = { ...file("index", [QUOTE]) };
    const catalog = blockCatalog([index], [{ path: "apps/customer-self-service/tests/car.spec.ts", kind: "test", imports: ["../blocks"] }]);
    assert.deepEqual(catalog.items[0]?.usedBy.tests, ["apps/customer-self-service/tests/car.spec.ts"]);
  });

  it("names a block file that imports a file of tests as an anomaly", () => {
    const catalog = blockCatalog([file("quote", [QUOTE], ["../tests/quote.spec.ts", "./shared.ts"])], []);
    assert.deepEqual(catalog.anomalies, [{ kind: "imports_test", path: "apps/customer-self-service/blocks/quote.ts", imported: "../tests/quote.spec.ts" }]);
  });

  it("chains each journey with the blocks it calls, in the order of their paths, and none by default", () => {
    const journeys = [
      {
        path: "journeys/customer-self-service/quote.spec.ts",
        code: [{ kind: "call" as const, module: "../../apps/customer-self-service/blocks/quote.ts", name: "requestQuote", arguments: [], outputs: [] }],
      },
      { path: "journeys/customer-self-service/broken.spec.ts", code: undefined },
    ];
    const catalog = blockCatalog([file("quote", [QUOTE])], [], journeys);
    assert.deepEqual(
      catalog.journeys.map(({ path, chain, unreadable }) => [path, chain.map((link) => (link.kind === "block" ? link.title : "")), unreadable]),
      [
        ["journeys/customer-self-service/quote.spec.ts", ["Request a quote"], undefined],
        ["journeys/customer-self-service/broken.spec.ts", [], true],
      ],
    );
    assert.deepEqual(blockCatalog([file("quote", [QUOTE])], []).journeys, []);
  });

  it("tells what each block needs before it, from the tests and the journeys that give it an output of another", () => {
    const accept: ExportedFunction = { ...QUOTE, name: "acceptQuote", title: "Accept a quote", inputs: [{ name: "quoteId", type: "string", parameter: 1 }] };
    const code = [
      { kind: "call" as const, module: "../../blocks/quote.ts", name: "requestQuote", arguments: [], outputs: ["quoteId"] },
      {
        kind: "call" as const,
        module: "../../blocks/quote.ts",
        name: "acceptQuote",
        arguments: [
          { expression: "page", root: "page" },
          { expression: "quoteId", root: "quoteId" },
        ],
        outputs: [],
      },
    ];
    const catalog = blockCatalog([file("quote", [QUOTE, accept])], [], [], [{ path: "apps/customer-self-service/tests/quotes/accept.spec.ts", code }]);
    assert.deepEqual(
      catalog.items.map(({ name, requires }) => [name, requires]),
      [
        ["requestQuote", undefined],
        [
          "acceptQuote",
          [
            {
              application: "customer-self-service",
              name: "requestQuote",
              title: "Request a quote",
              path: "apps/customer-self-service/blocks/quote.ts",
              input: "quoteId",
              data: "quoteId",
            },
          ],
        ],
      ],
    );
    assert.deepEqual(catalog.journeys, []);
  });

  it("names a block file a syntax error keeps from being read as an anomaly", () => {
    const catalog = blockCatalog([{ ...file("quote", []), unreadable: true }], []);
    assert.deepEqual(catalog.anomalies, [{ kind: "unreadable", path: "apps/customer-self-service/blocks/quote.ts" }]);
  });
});

describe("the file an import names", () => {
  it("is its path from the root, without its extension", () => {
    assert.equal(importedModule("apps/shop/tests/a.spec.ts", "../blocks/cart.ts"), "apps/shop/blocks/cart");
  });

  it("is none for a package", () => {
    assert.equal(importedModule("apps/shop/tests/a.spec.ts", "@playwright/test"), undefined);
  });
});

describe("the blocks a file imports", () => {
  it("are those of the files of blocks it imports, in their order", () => {
    const blocks = [{ path: "apps/shop/blocks/cart.ts" }, { path: "apps/shop/blocks/pay.ts" }, { path: "apps/shop/blocks/index.ts" }];
    assert.deepEqual(importedBlocks("apps/shop/tests/a.spec.ts", ["../blocks", "@playwright/test", "../blocks/cart.js"], blocks), [blocks[0], blocks[2]]);
  });
});
