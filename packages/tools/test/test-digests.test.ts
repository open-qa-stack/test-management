import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { declaredTests, testDigests } from "../src/source-code/test-digests.ts";

/** A file of two tests of the orders, the second in a group. */
const FILE = `import { expect, test } from "@playwright/test";

test("Search an order", { tag: ["@level-functional"] }, async ({ page }) => {
  await page.goto("/orders");
});

test.describe("Orders", () => {
  test("Filter by date", async ({ page }) => {
    await expect(page.getByRole("row")).toHaveCount(3);
  });
});
`;

/** The digest of a test of a file, by its titles. */
async function digestOf(text: string, title: string): Promise<string | undefined> {
  return (await testDigests(text)).get(title);
}

describe("the digest of each test of a file", () => {
  it("names each test by the titles of the groups that hold it then its own", async () => {
    const digests = await testDigests(FILE);
    assert.deepEqual([...digests.keys()], ["Search an order", "Orders › Filter by date"]);
    assert.ok([...digests.values()].every((digest) => /^[0-9a-f]{64}$/.test(digest)));
  });

  it("stays the same through comments, spaces, line breaks, quotes, semicolons, trailing commas and the other tests of the file", async () => {
    const reworked = `import { expect, test } from '@playwright/test'
// The search of the orders.
test('Search an order', { tag: ['@level-functional',], }, async ({ page }) => {
  /* The list of the orders. */
  await page.goto('/orders') // there
})
test.describe('Orders', () => { test('Filter by date', async ({ page }) => { await expect(page.getByRole('row')).toHaveCount(4) }) })
`;
    assert.equal(await digestOf(reworked, "Search an order"), await digestOf(FILE, "Search an order"));
    assert.notEqual(await digestOf(reworked, "Orders › Filter by date"), await digestOf(FILE, "Orders › Filter by date"));
  });

  it("changes with the title, the details or the body of the test", async () => {
    const search = await digestOf(FILE, "Search an order");
    for (const variant of [
      FILE.replace('"@level-functional"', '"@level-smoke"'),
      FILE.replace('"/orders"', '"/orders?page=2"'),
      FILE.replace('await page.goto("/orders");', 'await page.goto("/orders");\n  await page.reload();'),
      FILE.replace("async ({ page })", "async ({ page, request })"),
    ])
      assert.notEqual(await digestOf(variant, "Search an order"), search);
    assert.equal(await digestOf(FILE.replace('test("Search an order"', 'test("Search the orders"'), "Search an order"), undefined);
  });

  it("reads the tests the runner reads: modified, in templates, in anonymous and modified groups, the first of a name only", async () => {
    const file = `
test.only(\`Search an order\`, async () => {});
test.skip("Skipped", async () => {});
test.describe.serial("Orders", () => {
  test.describe(() => {
    test.fixme("Filter", async () => {});
  });
});
test("Search an order", async () => { await other(); });
`;
    assert.deepEqual([...(await testDigests(file)).keys()], ["Search an order", "Skipped", "Orders ›  › Filter"]);
    assert.equal(await digestOf(file, "Search an order"), await digestOf("test.only(`Search an order`, async () => {});", "Search an order"));
  });

  it("leaves out what declares no test it can name: hooks, steps, configurations, titles built from values, other calls", async () => {
    const file = `
test.beforeEach(async () => {});
test.describe.configure({ mode: "serial" });
test.describe(title, () => { test("Inside", async () => {}); });
test.use({ locale: "fr-FR" });
test.step.skip("Step", async () => {});
test(\`Search \${name}\`, async () => {});
test(name, async () => {});
expect(test).toBeDefined();
other.test("Other", async () => {});
items[0]("Indexed", async () => {});
test\`Tagged\`;
`;
    assert.deepEqual([...(await testDigests(file)).keys()], []);
  });

  it("reads none in a text with a syntax error", async () => {
    assert.deepEqual(await testDigests('test("Search an order", async () => {'), new Map());
  });
});

describe("the tests a file declares", () => {
  it("are each named as the runner reports them, with their tags and their steps, the first of a name counting", async () => {
    const declared = await declaredTests(
      [
        'test.describe("Orders", () => {',
        '  test("List", { tag: ["@a", 1, "@b"], timeout: 5 }, async () => {',
        '    await test.step("1. Open", async () => {',
        "      await test.step(`2. Look`, async () => {});",
        "    });",
        "    await test.step(name, async () => {});",
        "  });",
        '  test("Find", { timeout: 5 }, async () => {});',
        '  test("Find", async () => {});',
        "});",
      ].join("\n"),
    );
    assert.deepEqual(
      declared.tests.map(({ title, tags, steps }) => [title, tags, steps]),
      [
        ["Orders › List", ["@a", "@b"], ["1. Open", "2. Look"]],
        ["Orders › Find", [], []],
      ],
    );
    assert.deepEqual([declared.duplicates, declared.unreadable], [["Orders › Find"], false]);
    assert.match(declared.tests[0]!.digest, /^[0-9a-f]{64}$/);
  });

  it("are none in a file that holds a syntax error, which is told unreadable", async () => {
    assert.deepEqual(await declaredTests('test("Broken", async () => {\n'), { tests: [], duplicates: [], unreadable: true });
  });

  it("tell the calls of an API each step makes with the request fixture, the path as the test writes it", async () => {
    const text = [
      'test("Create a customer", async ({ request }) => {',
      '  const { body1 } = await test.step("1. Create", async () => {',
      '    const response1 = await request.post("customers", { data: {} });',
      "    return { body1: await response1.json() };",
      "  });",
      '  await test.step("2. Read then remove", async () => {',
      "    await request.get(`customers/${body1.id}`);",
      "    await request.delete(path);",
      "    await request.dispose();",
      '    await other.get("x");',
      "  });",
      '  await test.step("3. Wait", async () => {});',
      "});",
    ].join("\n");
    const [created] = (await declaredTests(text)).tests;
    assert.deepEqual(created!.requests, [["POST customers"], ["GET customers/${body1.id}"], []]);
  });
});
