import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "vitest";
import type { Block } from "@open-qa-stack/domain";
import { BlockProposals, type ProposedBlock } from "../src/designer/block-proposals.ts";
import { WrittenFiles } from "../src/designer/written-files.ts";

const LAYOUT = { appsDir: "apps", blocksDir: "blocks", journeysDir: "journeys" };
const FIXTURES = `export interface Page { goto(url: string): Promise<void> }
export declare const test: { step<T>(title: string, body: () => Promise<T>): Promise<T> };
`;
const ORDERS = `import { test, type Page } from "../../../fixtures.ts";

/** Opens the orders. */
export function openOrders(page: Page): Promise<void> {
  return test.step("Open the orders", async () => {
    await page.goto("/orders");
  });
}
`;
/** The block of the repository the catalogue starts with. */
const OPEN_ORDERS: Block = {
  application: "shop",
  name: "openOrders",
  title: "Open the orders",
  signature: "(page: Page) => Promise<void>",
  inputs: [],
  path: "apps/shop/blocks/orders.ts",
  code: "export function block() {}",
  usedBy: { tests: [], journeys: [] },
};
const TEST_PATH = "journeys/shop/orders/tickets/order-ticket.spec.ts";
const TICKETS_PATH = "apps/desk/blocks/tickets.ts";

/** A block file of the desk with one block, of the name and title given. */
const tickets = (name = "openTicket", title = "Open the ticket of an order") => `import { test, type Page } from "../../../fixtures.ts";

/** Opens the ticket of an order. */
export function ${name}(page: Page): Promise<void> {
  return test.step(${JSON.stringify(title)}, async () => {
    await page.goto("/tickets");
  });
}
`;
/** The identifier the n-th block created is given. */
const idOf = (n: number) => `0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a${String(40 + n)}`;
/** A block file of the desk as it is written, its block given the n-th identifier. */
const written = (content: string, n = 0) =>
  content.replace("/** Opens the ticket of an order. */", `/**\n * Opens the ticket of an order.\n *\n * @oqas-id ${idOf(n)}\n */`);
const block = (content: string, file = "tickets.ts", application = "desk"): ProposedBlock => ({
  application,
  file,
  content,
  reason: "No block of the desk opens the ticket of an order.",
});
/** A test that imports the modules given. */
const test = (...modules: string[]) =>
  `${modules.map((module) => `import { openTicket } from "${module}";\n`).join("")}import { test } from "@playwright/test";\n\ntest("t", async () => {});\n`;
const IMPORTING = test("../../../../apps/desk/blocks/tickets.ts");

let root: string;
let files: WrittenFiles;
let proposals: BlockProposals;
let checked: string[];
let given: number;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "block-proposals-"));
  for (const [path, content] of [
    ["fixtures.ts", FIXTURES],
    ["apps/shop/blocks/orders.ts", ORDERS],
  ] as const) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  files = new WrittenFiles(root);
  checked = [];
  given = 0;
  proposals = new BlockProposals(
    root,
    LAYOUT,
    files,
    async (path, content) => {
      checked.push(path);
      return content.includes("SECRET") ? ["The proposal holds the value of TOKEN; read it with process.env.TOKEN instead."] : [];
    },
    [OPEN_ORDERS],
    () => idOf(given++),
  );
});
afterEach(() => rm(root, { recursive: true, force: true }));

const codes = (refusals: readonly { code: string }[]) => refusals.map((refusal) => refusal.code);
const held = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : undefined);

describe("the blocks a test creates", () => {
  it("writes a block file the test imports, keeps it with the text kept, with why, and tells it to the next scenarios", async () => {
    assert.deepEqual(await proposals.propose(["shop", "desk"], TEST_PATH, IMPORTING, [block(tickets())]), []);
    assert.deepEqual(checked, [TICKETS_PATH]);
    assert.equal(held(TICKETS_PATH), written(tickets()));
    assert.deepEqual(proposals.settle(IMPORTING), [
      {
        application: "desk",
        name: "openTicket",
        title: "Open the ticket of an order",
        path: TICKETS_PATH,
        reason: "No block of the desk opens the ticket of an order.",
      },
    ]);
    await proposals.flush();
    assert.equal(held(TICKETS_PATH), written(tickets()));
    assert.deepEqual(
      proposals.catalog.map((known) => [known.name, known.id, known.description]),
      [
        ["openOrders", undefined, undefined],
        ["openTicket", idOf(0), "Opens the ticket of an order."],
      ],
    );
    assert.deepEqual(files.paths, [TICKETS_PATH]);
  });

  it("refuses, before writing it, a file for an application the scenario does not act on, of another name, given twice, already there, or whose text the gates refuse", async () => {
    const refused = await proposals.propose(["shop", "desk"], TEST_PATH, IMPORTING, [
      block(tickets(), "tickets.ts", "billing"),
      block(tickets(), "Tickets.ts"),
      block(tickets(), "orders.ts", "shop"),
      block(`${tickets()}// SECRET\n`),
      block(tickets()),
    ]);
    assert.deepEqual(codes(refused), ["BLOCK-PLACE", "BLOCK-PLACE", "BLOCK-FILE", "BLOCK-CODE", "BLOCK-PLACE"]);
    assert.match(
      refused[0]!.message,
      /is for billing, which the scenario does not act on\. A block goes to an application the scenario acts on: shop, desk\.$/,
    );
    assert.match(refused[2]!.message, /^apps\/shop\/blocks\/orders\.ts already exists in the test repository, .* but one the test it repairs imports\./);
    assert.match(refused[3]!.message, /^apps\/desk\/blocks\/tickets\.ts: The proposal holds the value of TOKEN/);
    assert.equal(held(TICKETS_PATH), undefined);
    assert.equal(held("apps/shop/blocks/orders.ts"), ORDERS);
  });

  it("refuses a file that does not parse, exports no block, a function that does not return its step, or imports a test, and puts it back", async () => {
    const broken = await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block("export function (")]);
    assert.deepEqual(codes(broken), ["BLOCK-SYNTAX"]);
    const none = await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block("export const LIMIT = 3;\n")]);
    assert.deepEqual(codes(none), ["BLOCK-STEP"]);
    const stepless = await proposals.propose(["desk"], TEST_PATH, IMPORTING, [
      block(`${tickets()}import "../tests/order.spec.ts";\nexport function count(): number {\n  return 3;\n}\n`),
    ]);
    assert.deepEqual(codes(stepless), ["BLOCK-STEP", "BLOCK-IMPORT"]);
    assert.match(stepless[0]!.message, /^count of apps\/desk\/blocks\/tickets\.ts does not return its step/);
    assert.equal(held(TICKETS_PATH), undefined);
  });

  it("refuses a block of the name of another of its application, or of the title of another of the repository, and names it", async () => {
    const refused = await proposals.propose(["shop"], "journeys/shop/a.spec.ts", test("../../apps/shop/blocks/more.ts"), [
      block(tickets("openOrders", "Open the orders"), "more.ts", "shop"),
    ]);
    assert.deepEqual(codes(refused), ["BLOCK-NAME", "BLOCK-TITLE"]);
    assert.equal(
      refused[0]!.message,
      'the block openOrders of apps/shop/blocks/more.ts has the name of openOrders(page: Page) => Promise<void>, step "Open the orders", in apps/shop/blocks/orders.ts. When it does the same, import that one; otherwise give it a name of its own.',
    );
    assert.equal(held("apps/shop/blocks/more.ts"), undefined);
  });

  it("refuses a block file the test does not import, and says how to import it", async () => {
    const refused = await proposals.propose(["desk"], TEST_PATH, test(), [block(tickets())]);
    assert.deepEqual(codes(refused), ["BLOCK-UNUSED"]);
    assert.deepEqual(codes(await proposals.propose(["desk"], TEST_PATH, "import {", [block(tickets())])), ["BLOCK-UNUSED"]);
    const computed = `const module = "./x.ts";\nawait import(module);\n`;
    assert.deepEqual(codes(await proposals.propose(["desk"], TEST_PATH, computed, [block(tickets())])), ["BLOCK-UNUSED"]);
    assert.match(refused[0]!.message, /Import it from "\.\.\/\.\.\/\.\.\/\.\.\/apps\/desk\/blocks\/tickets\.ts", or leave it out\.$/);
  });

  it("puts back what an earlier run gave and a later one no longer does, and keeps the files of the run of the text kept", async () => {
    await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block(tickets())]);
    const later = `${IMPORTING}// later\n`;
    await proposals.propose(["desk"], TEST_PATH, later, [block(tickets("openTicket", "Open a ticket"))]);
    assert.match(held(TICKETS_PATH)!, /"Open a ticket"/);
    assert.deepEqual(
      proposals.settle(IMPORTING).map((created) => created.title),
      ["Open the ticket of an order"],
    );
    await proposals.flush();
    assert.equal(held(TICKETS_PATH), written(tickets()));
    assert.deepEqual(await proposals.propose(["desk"], TEST_PATH, test(), []), []);
    assert.equal(held(TICKETS_PATH), written(tickets()));
  });

  it("puts back every file of a scenario closed without a text it ran, or by a run that gave none", async () => {
    await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block(tickets())]);
    assert.deepEqual(proposals.settle(undefined), []);
    await proposals.flush();
    assert.equal(held(TICKETS_PATH), undefined);
    await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block(tickets())]);
    assert.deepEqual(await proposals.propose(["desk"], TEST_PATH, test(), []), []);
    assert.equal(held(TICKETS_PATH), undefined);
    assert.deepEqual(proposals.settle(test()), []);
    assert.deepEqual(files.paths, []);
  });

  it("refuses a block that bears the identifier of another block, and keeps the one a block created bears", async () => {
    await writeFile(join(root, "apps/shop/blocks/orders.ts"), ORDERS.replace("/** Opens the orders. */", `/** @oqas-id ${idOf(9)} */`));
    const copied = await proposals.propose(["desk"], TEST_PATH, IMPORTING, [
      block(tickets().replace("/** Opens the ticket of an order. */", `/** @oqas-id ${idOf(9)} */`)),
    ]);
    assert.deepEqual(codes(copied), ["BLOCK-ID"]);
    assert.equal(
      copied[0]!.message,
      `openTicket of ${TICKETS_PATH} bears the identifier @oqas-id ${idOf(9)} of another block: leave the tag @oqas-id out of a block created, which is given its own.`,
    );
    assert.equal(held(TICKETS_PATH), undefined);
    const own = tickets().replace("/** Opens the ticket of an order. */", `/** @oqas-id ${idOf(5)} */`);
    assert.deepEqual(await proposals.propose(["desk"], TEST_PATH, IMPORTING, [block(own)]), []);
    assert.equal(held(TICKETS_PATH), own);
  });
});

describe("the blocks a test that repairs one changes", () => {
  const ORDERS_PATH = "apps/shop/blocks/orders.ts";
  /** The orders block, its step renamed: the application changed on purpose. */
  const RENAMED = ORDERS.replace('"Open the orders"', '"Open the list of the orders"');
  const REPAIRING = `import { openOrders } from "../../../../apps/shop/blocks/orders.ts";\nimport { test } from "@playwright/test";\n\ntest("t", async () => {});\n`;
  const changed = (content: string): ProposedBlock => ({ application: "shop", file: "orders.ts", content, reason: "The orders are now a list." });

  it("writes a file of blocks the repaired test imports, gives its block without one an identifier, and puts its blocks in place of theirs", async () => {
    assert.deepEqual(await proposals.propose(["shop"], TEST_PATH, REPAIRING, [changed(RENAMED)], [ORDERS_PATH]), []);
    assert.match(held(ORDERS_PATH)!, /"Open the list of the orders"/);
    assert.match(held(ORDERS_PATH)!, new RegExp(`@oqas-id ${idOf(0)}`));
    // A file changed is no block created: none is told, and the catalogue holds the block once, as changed.
    assert.deepEqual(proposals.settle(REPAIRING), []);
    await proposals.flush();
    assert.deepEqual(
      proposals.catalog.map((known) => [known.name, known.title, known.id]),
      [["openOrders", "Open the list of the orders", idOf(0)]],
    );
    assert.deepEqual(proposals.changed, [ORDERS_PATH]);
  });

  it("puts the file back as the repository has it when the scenario closes without the run that changed it", async () => {
    assert.deepEqual(await proposals.propose(["shop"], TEST_PATH, REPAIRING, [changed(RENAMED)], [ORDERS_PATH]), []);
    assert.deepEqual(proposals.settle(undefined), []);
    await proposals.flush();
    assert.equal(held(ORDERS_PATH), ORDERS);
    assert.deepEqual(proposals.changed, []);
    assert.deepEqual(proposals.catalog, [OPEN_ORDERS]);
  });

  it("refuses a change that gives a block of the file the title of another block of the repository", async () => {
    await mkdir(join(root, "apps/shop/blocks"), { recursive: true });
    await writeFile(join(root, "apps/shop/blocks/cart.ts"), ORDERS.replace("openOrders", "openCart").replace('"Open the orders"', '"Open the cart"'));
    const refused = await proposals.propose(["shop"], TEST_PATH, REPAIRING, [changed(ORDERS.replace('"Open the orders"', '"Open the cart"'))], [ORDERS_PATH]);
    assert.ok(codes(refused).includes("BLOCK-TITLE"));
    assert.equal(held(ORDERS_PATH), ORDERS);
  });
});
