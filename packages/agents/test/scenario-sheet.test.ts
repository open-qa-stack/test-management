import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, it } from "vitest";
import type { ExpectedElement, PlannedScenario } from "@open-qa-stack/domain";
import { CharterCheck, resolveCharter } from "@open-qa-stack/harness";
import { moduleSyntax } from "@open-qa-stack/tools";
import { JOURNEY_BLOCKS } from "../src/designer/block-sheet.ts";
import { DesignCursor } from "../src/designer/design-cursor.ts";
import { scenarioSheet, skeleton } from "../src/designer/scenario-sheet.ts";

/** Types of `@playwright/test` that a skeleton uses. */
const PLAYWRIGHT_TYPES = `
export interface Locator { click(): Promise<void>; fill(value: string): Promise<void>; filter(options: { visible?: boolean }): Locator; count(): Promise<number>; inputValue(): Promise<string>; }
export interface BrowserContext { newPage(): Promise<Page>; }
export interface Page {
  goto(url: string): Promise<void>;
  reload(): Promise<void>;
  screenshot(): Promise<Uint8Array>;
  getByText(text: string): Locator;
  getByRole(role: string, options?: { name?: string; exact?: boolean }): Locator;
}
export interface TestInfo { attach(name: string, options: { body: Uint8Array; contentType: string }): Promise<void>; }
export interface APIResponse { json(): Promise<any>; }
export interface APIRequestContext {
  post(url: string, options?: { data?: unknown }): Promise<APIResponse>;
  delete(url: string): Promise<APIResponse>;
  dispose(): Promise<void>;
}
export interface PlaywrightWorkerArgs { request: { newContext(options: { baseURL?: string; extraHTTPHeaders?: Record<string, string> }): Promise<APIRequestContext> }; }
type Body = (fixtures: { page: Page; context: BrowserContext; playwright: PlaywrightWorkerArgs }, testInfo: TestInfo) => Promise<void>;
export declare const test: ((title: string, body: Body) => void) & ((title: string, details: { tag: string[] }, body: Body) => void) & { step<T>(title: string, body: () => Promise<T>): Promise<T> };
export declare const expect: ((actual: unknown) => { toBeOK(): Promise<void>; toBeVisible(): Promise<void>; toBeHidden(): Promise<void>; toHaveValue(value: string): Promise<void>; toHaveCount(count: number): Promise<void>; not: { toHaveCount(count: number): Promise<void> } }) & {
  poll(read: () => Promise<unknown>): { toBe(expected: unknown): Promise<void>; toBeGreaterThan(expected: number): Promise<void> };
};
`;

const repository = mkdtempSync(join(tmpdir(), "skeleton-"));
afterAll(() => rmSync(repository, { recursive: true, force: true }));
for (const [path, content] of Object.entries({
  "node_modules/@playwright/test/package.json": JSON.stringify({ name: "@playwright/test", version: "0.0.0", types: "index.d.ts" }),
  "node_modules/@playwright/test/index.d.ts": PLAYWRIGHT_TYPES,
})) {
  mkdirSync(dirname(join(repository, path)), { recursive: true });
  writeFileSync(join(repository, path), content);
}

const SEARCH: PlannedScenario = {
  id: "search-order-by-customer",
  title: 'Search an order by "customer" name',
  intent: "Verifies that a search by last name finds the order of the customer.",
  kind: "functional",
  level: "functional",
  effect: "read",
  case: "nominal",
  application: "shop",
  domain: "orders",
  feature: "listing",
  sources: [{ source: "orders-db", item: "public.orders" }],
  data: [{ value: "Veldane", from: "orders-db" }],
  steps: [
    { action: "Open the orders", code: [], expects: [] },
    {
      action: "Search the orders\nof Veldane.",
      code: [],
      expects: [
        { result: "The table lists the order of Mira Veldane only", shows: ["ORD-1042", "Mira Veldane"], absent: ["ORD-1057"], elements: [] },
        { result: "The count says one", shows: ["1 order"], absent: [], elements: [] },
      ],
    },
  ],
};

/** The scenario as a plan keeps it once its steps were done on the screens: with the code of each step, and the elements given. */
const explored = (first: readonly ExpectedElement[], second: readonly ExpectedElement[]): PlannedScenario => ({
  ...SEARCH,
  steps: [
    { ...SEARCH.steps[0]!, code: ['await page.goto("/orders");'] },
    {
      ...SEARCH.steps[1]!,
      code: [
        'await page.getByRole("searchbox", { name: "Search orders", exact: true }).fill("Veldane");',
        'await page.getByRole("button", { name: "Search", exact: true }).click();',
      ],
      expects: [
        { ...SEARCH.steps[1]!.expects[0]!, elements: first },
        { ...SEARCH.steps[1]!.expects[1]!, elements: second },
      ],
    },
  ],
});
const SHOWN = explored(
  [
    { text: "ORD-1042", locator: 'page.getByRole("cell", { name: "ORD-1042", exact: true })', field: false },
    { text: "Mira Veldane", locator: 'page.getByRole("row", { name: "ORD-1042 Mira Veldane" })', field: false },
    { text: "ORD-1057", locator: 'page.getByRole("cell", { name: "ORD-1057", exact: true })', field: false },
  ],
  [{ text: "1 order", locator: 'page.getByRole("textbox", { name: "Count", exact: true })', field: true }],
);
/** The scenario when several elements share the locator of two of its texts, one shown, one gone. */
const SHARED = explored(
  [
    { text: "Mira Veldane", locator: 'page.getByRole("cell", { name: "Mira Veldane", exact: true })', field: false, count: 2 },
    { text: "ORD-1057", locator: 'page.getByRole("cell", { name: "ORD-1057", exact: true })', field: false, count: 3 },
  ],
  [],
);

describe("the skeleton of a test", () => {
  it("holds one test.step per step, titled by its number, with what to do when the plan gives no code, an assertion of each text of its expects, and a screenshot when asked", () => {
    assert.equal(
      skeleton(SEARCH, true),
      `import { expect, test } from "@playwright/test";

test("Search an order by \\"customer\\" name", { tag: ["@level-functional","@domain-orders","@feature-listing","@app-shop","@kind-functional","@case-nominal","@data-read"] }, async ({ page }, testInfo) => {
  await test.step("1. Open the orders", async () => {
    // Do: Open the orders. Copy the code lines the browser tools returned.
    await testInfo.attach("1", { body: await page.screenshot(), contentType: "image/png" });
  });
  await test.step("2. Search the orders of Veldane", async () => {
    // Do: Search the orders of Veldane. Copy the code lines the browser tools returned.
    // Expect 2.1: The table lists the order of Mira Veldane only.
    await expect(page.getByText("ORD-1042").filter({ visible: true })).not.toHaveCount(0);
    await expect(page.getByText("Mira Veldane").filter({ visible: true })).not.toHaveCount(0);
    await expect(page.getByText("ORD-1057")).toBeHidden();
    // Expect 2.2: The count says one.
    await expect(page.getByText("1 order").filter({ visible: true })).not.toHaveCount(0);
    await testInfo.attach("2", { body: await page.screenshot(), contentType: "image/png" });
  });
});
`,
    );
    assert.doesNotMatch(skeleton(SEARCH, false), /testInfo/);
  });

  it("holds the lines of code the plan gives for each step, in place of what to do, and asserts each text on the element the plan gives for it", () => {
    assert.equal(
      skeleton(SHOWN, false),
      `import { expect, test } from "@playwright/test";

test("Search an order by \\"customer\\" name", { tag: ["@level-functional","@domain-orders","@feature-listing","@app-shop","@kind-functional","@case-nominal","@data-read"] }, async ({ page }) => {
  await test.step("1. Open the orders", async () => {
    await page.goto("/orders");
  });
  await test.step("2. Search the orders of Veldane", async () => {
    await page.getByRole("searchbox", { name: "Search orders", exact: true }).fill("Veldane");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    // Expect 2.1: The table lists the order of Mira Veldane only.
    await expect(page.getByRole("cell", { name: "ORD-1042", exact: true })).toBeVisible();
    await expect(page.getByRole("row", { name: "ORD-1042 Mira Veldane" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "ORD-1057", exact: true })).toBeHidden();
    // Expect 2.2: The count says one.
    await expect(page.getByRole("textbox", { name: "Count", exact: true })).toHaveValue("1 order");
  });
});
`,
    );
  });

  it("runs the step that restores, and those after it, whatever the steps before did: a test that fails leaves the data as it found it", async () => {
    const restoring = {
      ...SHOWN,
      effect: "write" as const,
      steps: [...SHOWN.steps, { ...SHOWN.steps[0]!, action: "Put the order back", restores: true }, SHOWN.steps[0]!],
    };
    const content = skeleton(restoring, false);
    assert.ok(
      content.includes(["  try {", '    await test.step("1. Open the orders", async () => {', '      await page.goto("/orders");', "    });"].join("\n")),
      content,
    );
    assert.ok(
      content.endsWith(
        [
          "  } finally {",
          '    await test.step("3. Put the order back", async () => {',
          '      await page.goto("/orders");',
          "    });",
          '    await test.step("4. Open the orders", async () => {',
          '      await page.goto("/orders");',
          "    });",
          "  }",
          "});",
          "",
        ].join("\n"),
      ),
      content,
    );
    // The steps are found where they are, and the charter has nothing against the form.
    const syntax = await moduleSyntax(content);
    assert.ok(syntax.ok);
    assert.deepEqual(
      syntax.outline.steps.map((step) => step.title),
      ["1. Open the orders", "2. Search the orders of Veldane", "3. Put the order back", "4. Open the orders"],
    );
    const charter = resolveCharter({ disable: [], add: [] });
    assert.ok(charter.ok);
    assert.deepEqual(await new CharterCheck({ repository, rules: charter.rules }).check({ path: "apps/shop/put-back.spec.ts", content }), []);
  });

  it("ends a visual step with the comparison of the whole page with its references, its image then its tree, and holds no instruction for the agent", () => {
    const visual = {
      ...SEARCH,
      kind: "visual" as const,
      steps: [
        {
          action: "Open /orders and compare the screen with its reference",
          code: ['await page.goto("/orders");'],
          screenshot: { tolerance: 0.01 },
          expects: [],
        },
      ],
    };
    assert.ok(
      skeleton(visual, false).includes(
        [
          '    await page.goto("/orders");',
          '    await expect(page).toHaveScreenshot({ fullPage: true, animations: "disabled", maxDiffPixelRatio: 0.01 });',
          '    await expect(page.locator("body")).toMatchAriaSnapshot();',
          "  });",
        ].join("\n"),
      ),
      skeleton(visual, false),
    );
    assert.doesNotMatch(skeleton(visual, false), /mask/);
  });

  it("writes once an assertion two expects of a step give, under the first of them", () => {
    const [open, search] = SEARCH.steps as [PlannedScenario["steps"][number], PlannedScenario["steps"][number]];
    const twice = { ...SEARCH, steps: [open, { ...search, expects: [search.expects[0]!, { ...search.expects[1]!, shows: ["ORD-1042", "1 order"] }] }] };
    assert.deepEqual(skeleton(twice, false).split("\n").slice(8, 14), [
      "    // Expect 2.1: The table lists the order of Mira Veldane only.",
      '    await expect(page.getByText("ORD-1042").filter({ visible: true })).not.toHaveCount(0);',
      '    await expect(page.getByText("Mira Veldane").filter({ visible: true })).not.toHaveCount(0);',
      '    await expect(page.getByText("ORD-1057")).toBeHidden();',
      "    // Expect 2.2: The count says one.",
      '    await expect(page.getByText("1 order").filter({ visible: true })).not.toHaveCount(0);',
    ]);
  });

  it("asserts a text several elements share the locator of by their number: one at least, or none left", () => {
    assert.deepEqual(
      skeleton(SHARED, false)
        .split("\n")
        .filter((line) => line.includes("getByRole") && line.includes("Count(")),
      [
        '    await expect(page.getByRole("cell", { name: "Mira Veldane", exact: true }).filter({ visible: true })).not.toHaveCount(0);',
        '    await expect(page.getByRole("cell", { name: "ORD-1057", exact: true })).toHaveCount(0);',
      ],
    );
  });

  it("parses, and keeps the default charter as it is, with or without the code and the elements of the plan", async () => {
    const charter = resolveCharter({ disable: [], add: [] });
    assert.ok(charter.ok);
    for (const scenario of [SEARCH, SHOWN, SHARED]) {
      const content = skeleton(scenario, true);
      assert.ok((await moduleSyntax(content)).ok);
      assert.deepEqual(
        await new CharterCheck({ repository, rules: charter.rules }).check({
          path: "apps/shop/search-order-by-customer.spec.ts",
          content,
        }),
        [],
      );
    }
  });
});

describe("the skeleton of a test of the screens that prepares its data through the API", () => {
  const CREATE = 'const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });\nconst body1 = await response1.json();';
  const REMOVE = "const response3 = await request.delete(`customers/${body1.customerId}`);";
  const OPEN = 'await page.goto("/customers");';
  const PREPARED: PlannedScenario = {
    ...SEARCH,
    effect: "write",
    steps: [
      { action: "Create the customer through the API", code: [CREATE], lines: [{ application: "shop", code: CREATE, api: true }], expects: [] },
      { action: "Open the customers", code: [OPEN], lines: [{ application: "shop", screen: "/customers", code: OPEN }], expects: [] },
      { action: "Remove the customer through the API", restores: true, code: [REMOVE], lines: [{ application: "shop", code: REMOVE, api: true }], expects: [] },
    ],
  };

  it("calls the API with a request context of its own, which sends its key, asserts that each call succeeds, and disposes of it whatever the steps did", async () => {
    const content = skeleton(PREPARED, false, undefined, { shop: { header: "Authorization", prefix: "Bearer ", valueEnv: "SHOP_KEY" } });
    const lines = content.split("\n");
    assert.ok(lines[2]!.endsWith("async ({ page, playwright }) => {"), lines[2]);
    // The step that creates the customer runs before the try of the one that removes it, which reads its answer.
    assert.equal(
      lines.slice(3).join("\n"),
      `  const shopApi = await playwright.request.newContext({ baseURL: process.env.OQAS_API_URL_SHOP, extraHTTPHeaders: { "Authorization": \`Bearer \${process.env.SHOP_KEY!}\` } });
  try {
    const { body1 } = await test.step("1. Create the customer through the API", async () => {
      const response1 = await shopApi.post("customers", { data: { name: "Oqas Ada" } });
      await expect(response1).toBeOK();
      const body1 = await response1.json();
      return { body1 };
    });
    try {
      await test.step("2. Open the customers", async () => {
        await page.goto("/customers");
      });
    } finally {
      await test.step("3. Remove the customer through the API", async () => {
        const response3 = await shopApi.delete(\`customers/\${body1.customerId}\`);
        await expect(response3).toBeOK();
      });
    }
  } finally {
    await shopApi.dispose();
  }
});
`,
    );
    const syntax = await moduleSyntax(content);
    assert.ok(syntax.ok);
    // A request sent with the context of the API is an action of its step.
    assert.equal(syntax.outline.actions.length, 3);
    const charter = resolveCharter({ disable: [], add: [] });
    assert.ok(charter.ok);
    assert.deepEqual(await new CharterCheck({ repository, rules: charter.rules }).check({ path: "apps/shop/prepared.spec.ts", content }), []);
  });

  it("sends no header for an API that asks no key", () => {
    const content = skeleton(PREPARED, false);
    assert.ok(content.includes("  const shopApi = await playwright.request.newContext({ baseURL: process.env.OQAS_API_URL_SHOP });\n"), content);
  });

  it("puts back at once, with no try of its own, what the step just before it prepared", () => {
    const content = skeleton({ ...PREPARED, steps: [PREPARED.steps[0]!, PREPARED.steps[2]!] }, false);
    assert.ok(content.includes('    });\n    await test.step("2. Remove the customer through the API", async () => {'), content);
    assert.equal(content.match(/try \{/g)!.length, 1);
  });
});

describe("the skeleton of a test of several applications", () => {
  /** A search on the shop, then its effect checked on the desk of the customer service. */
  const CROSSING: PlannedScenario = {
    ...SEARCH,
    level: "cross-application",
    applications: ["customer-desk"],
    steps: [
      { ...SEARCH.steps[0]!, code: ['await page.goto("/orders");'] },
      {
        action: "Open the tickets of the desk",
        application: "customer-desk",
        code: ['await customerDeskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_CUSTOMER_DESK).href);'],
        expects: [
          {
            result: "The ticket of the order shows",
            shows: ["Ticket 12", "Open"],
            absent: [],
            elements: [{ text: "Ticket 12", locator: 'page.getByRole("link", { name: "Ticket 12", exact: true })', field: false }],
          },
        ],
      },
    ],
  };

  it("opens a tab for each other application, and asserts what a step done there expects on its tab", async () => {
    const content = skeleton(CROSSING, true);
    const lines = content.split("\n").map((line) => line.trim());
    assert.ok(lines.includes("const customerDeskPage = await context.newPage();"), content);
    assert.ok(content.includes("async ({ page, context }, testInfo) => {"), content);
    for (const line of [
      'await expect(customerDeskPage.getByRole("link", { name: "Ticket 12", exact: true })).toBeVisible();',
      'await expect(customerDeskPage.getByText("Open").filter({ visible: true })).not.toHaveCount(0);',
      'await testInfo.attach("2", { body: await customerDeskPage.screenshot(), contentType: "image/png" });',
      'await testInfo.attach("1", { body: await page.screenshot(), contentType: "image/png" });',
    ])
      assert.ok(lines.includes(line), `${line}\n${content}`);
    assert.ok((await moduleSyntax(content)).ok);
    const charter = resolveCharter({ disable: [], add: [] });
    assert.ok(charter.ok);
    assert.deepEqual(await new CharterCheck({ repository, rules: charter.rules }).check({ path: "apps/shop/search-order-by-customer.spec.ts", content }), []);
  });

  it("asks the fixtures of the repository for each application they give, whose page is its tab, and opens itself the tab of one they do not", async () => {
    const two = { ...CROSSING, applications: ["customer-desk", "billing"] };
    const given = skeleton(two, true, { module: "../fixtures.ts", applications: ["shop", "customer-desk", "billing"] });
    assert.ok(given.startsWith('import { expect, test } from "../fixtures.ts";\n'), given);
    assert.ok(given.includes("async ({ page, customerDesk, billing }, testInfo) => {"), given);
    assert.doesNotMatch(given, /newPage|customerDeskPage/);
    for (const line of [
      'await expect(customerDesk.page.getByRole("link", { name: "Ticket 12", exact: true })).toBeVisible();',
      'await testInfo.attach("2", { body: await customerDesk.page.screenshot(), contentType: "image/png" });',
    ])
      assert.ok(given.includes(line), `${line}\n${given}`);
    const partly = skeleton(two, false, { module: "../fixtures.ts", applications: ["customer-desk"] });
    assert.ok(partly.includes("async ({ page, customerDesk, context }) => {\n  const billingPage = await context.newPage();\n"), partly);
    assert.ok((await moduleSyntax(partly)).ok);
  });

  it("polls, at each passage to another application, in a step of its own, until the effect reached it, opening again the address the step ends on", async () => {
    const back = {
      action: "Open the order again",
      code: ['await page.getByRole("link", { name: "ORD-1042", exact: true }).click();'],
      expects: [
        {
          result: "The order holds the ticket",
          shows: ["Ticket 12"],
          absent: [],
          elements: [{ text: "Ticket 12", locator: 'page.getByLabel("Ticket", { exact: true })', field: true }],
        },
      ],
    };
    const content = skeleton({ ...CROSSING, steps: [...CROSSING.steps, back] }, false);
    const relays = content.split("\n").filter((line) => line.includes("Relay from"));
    assert.deepEqual(
      relays.map((line) => line.trim()),
      ['await test.step("Relay from shop to customer-desk", async () => {', 'await test.step("Relay from customer-desk to shop", async () => {'],
    );
    const lines = content.split("\n").map((line) => line.trim());
    const toDesk = lines.indexOf('await test.step("Relay from shop to customer-desk", async () => {');
    assert.deepEqual(lines.slice(toDesk - 1, toDesk + 8), [
      'await customerDeskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_CUSTOMER_DESK).href);',
      'await test.step("Relay from shop to customer-desk", async () => {',
      "// What was done on shop reached customer-desk: poll until it shows it.",
      "await expect.poll(async () => {",
      "await customerDeskPage.reload();",
      'return customerDeskPage.getByRole("link", { name: "Ticket 12", exact: true }).filter({ visible: true }).count();',
      "}).toBeGreaterThan(0);",
      "});",
      "// Expect 2.1: The ticket of the order shows.",
    ]);
    const toShop = lines.indexOf('await test.step("Relay from customer-desk to shop", async () => {');
    assert.deepEqual(lines.slice(toShop + 2, toShop + 5), [
      "await expect.poll(async () => {",
      'return page.getByLabel("Ticket", { exact: true }).inputValue();',
      '}).toBe("Ticket 12");',
    ]);
    assert.ok((await moduleSyntax(content)).ok);
  });

  it("checks no relay for a step on the application of the step before it, nor for one that expects no text to show", () => {
    const quiet = { ...CROSSING.steps[1]!, expects: [{ result: "Nothing left", shows: [], absent: ["Ticket 12"], elements: [] }] };
    assert.doesNotMatch(skeleton({ ...CROSSING, steps: [CROSSING.steps[0]!, quiet] }, false), /Relay|expect\.poll/);
    assert.doesNotMatch(skeleton(SEARCH, false), /Relay|expect\.poll/);
    const bare = { ...quiet, expects: [{ result: "It shows", shows: ["Open"], absent: [], elements: [] }] };
    assert.match(
      skeleton({ ...CROSSING, steps: [CROSSING.steps[0]!, bare] }, false),
      /return customerDeskPage\.getByText\("Open"\)\.filter\(\{ visible: true \}\)\.count\(\);/,
    );
  });

  it("asks for the application of the test when a line acts on one of its page objects, and for its page only when a line acts on it", () => {
    const step = { action: "Search Veldane", code: ['await shop.orders.searchTextbox.fill("Veldane");'], expects: [] };
    const fixtures = { module: "../fixtures.ts", applications: ["shop"] };
    assert.ok(skeleton({ ...SEARCH, steps: [step] }, false, fixtures).includes("async ({ shop }) => {"));
    const both = skeleton({ ...SEARCH, steps: [{ ...step, code: ['await page.goto("/orders");', ...step.code] }] }, false, fixtures);
    assert.ok(both.includes("async ({ page, shop }) => {"), both);
  });
});

describe("the sheet of a scenario", () => {
  it("names the scenario, its intent, its data, what it cites and its file before the skeleton, and ends with the next call", () => {
    const cursor = new DesignCursor({ scenarios: [SEARCH, { ...SEARCH, id: "other", data: [] }] }, (scenario) => `apps/shop/${scenario.id}.spec.ts`);
    const sheet = scenarioSheet(cursor, false).split("\n");
    assert.deepEqual(sheet.slice(0, 6), [
      'Scenario 1 of 2: search-order-by-customer — Search an order by "customer" name (functional level, functional, nominal, reads data), application shop.',
      "Intent: Verifies that a search by last name finds the order of the customer.",
      'Data: "Veldane" (orders-db).',
      "Cited: orders-db: public.orders.",
      "File: apps/shop/search-order-by-customer.spec.ts",
      "",
    ]);
    assert.equal(
      sheet.at(-1),
      "Next: check the skeleton of search-order-by-customer against its steps, complete what a comment asks, then call run_test with the whole file.",
    );
    // A test of several applications is told the others it acts on, and bears a tag for each.
    const crossing = new DesignCursor({ scenarios: [{ ...SEARCH, level: "cross-application", applications: ["desk"] }] }, () => "apps/shop/a.spec.ts");
    const told = scenarioSheet(crossing, false);
    assert.ok(told.includes("application shop; it also acts on desk, each in a tab of its own, as the skeleton gives them."), told);
    assert.ok(told.includes('"@app-shop","@app-desk"'), told);
    // A journey across applications is written with blocks, and creates those it lacks; no other scenario is told so.
    assert.ok(told.includes(`\n${JOURNEY_BLOCKS}\n`), told);
    assert.ok(!scenarioSheet(cursor, false).includes(JOURNEY_BLOCKS));
    // Its skeleton imports the fixtures the repository shares, from the folder of its file.
    const shared = scenarioSheet(crossing, false, { path: "apps/fixtures.ts", applications: ["desk"] });
    assert.ok(shared.includes('import { expect, test } from "../fixtures.ts";'), shared);
    assert.ok(shared.includes("async ({ page, desk }) => {"), shared);
    // A scenario without data says so, and a source cited whole is named alone.
    cursor.close();
    assert.deepEqual(
      scenarioSheet(new DesignCursor({ scenarios: [{ ...SEARCH, data: [], sources: [{ source: "shop" }] }] }, () => "x.spec.ts"), false)
        .split("\n")
        .slice(2, 4),
      ["Data: none.", "Cited: shop."],
    );
  });

  it("tells a scenario that writes to make the values it invents unique to the run, and no other", () => {
    const data = [
      { value: "Veldane", from: "orders-db" },
      { value: "ada@example.com", from: "made-up" },
    ];
    const sheetOf = (scenario: PlannedScenario) => scenarioSheet(new DesignCursor({ scenarios: [scenario] }, () => "x.spec.ts"), false).split("\n");
    const told = sheetOf({ ...SEARCH, effect: "write", data });
    assert.match(
      told[3]!,
      /^Made up: "ada@example\.com"\. The plan entered them already when it explored[^]*suffix of Date\.now\(\)[^]*enters or expects it\. So too for one a step expects back on a screen: a past run left it there, and only the value of this run proves it wrote\.$/,
    );
    assert.ok(!sheetOf({ ...SEARCH, data }).some((line) => line.startsWith("Made up:")));
    assert.ok(!sheetOf({ ...SEARCH, effect: "write" }).some((line) => line.startsWith("Made up:")));
  });

  it("tells a scenario that compares a screen, beside its skeleton, where the comparison stays and how to mask what changes, and no other", () => {
    const sheetOf = (scenario: PlannedScenario) => scenarioSheet(new DesignCursor({ scenarios: [scenario] }, () => "x.spec.ts"), false).split("\n");
    const [open, search] = SEARCH.steps as [PlannedScenario["steps"][number], PlannedScenario["steps"][number]];
    const told = sheetOf({ ...SEARCH, kind: "visual", steps: [open, { ...search, screenshot: { tolerance: 0.01 } }] });
    assert.equal(
      told[3],
      "Compared: a step that ends with toHaveScreenshot compares the whole screen with its reference, and the comparison stays at the end of that step. When the screen differs from one run to the next, add mask: [a locator of the zone that changes] to its options, as precise as can be; never raise the tolerance.",
    );
    assert.equal(told.filter((line) => line.includes("mask")).length, 1);
    assert.ok(!sheetOf(SEARCH).some((line) => line.startsWith("Compared:")));
  });
});

describe("the cursor of a design", () => {
  it("opens the scenarios in the order of the plan, counts the runs of the one open only, and names the next call", () => {
    const placed: string[] = [];
    const cursor = new DesignCursor({ scenarios: [SEARCH, { ...SEARCH, id: "other" }] }, (scenario) => {
      placed.push(scenario.id);
      return `apps/shop/${scenario.id}.spec.ts`;
    });
    assert.deepEqual(
      [cursor.scenario?.id, cursor.rank, cursor.path, placed],
      ["search-order-by-customer", 1, "apps/shop/search-order-by-customer.spec.ts", ["search-order-by-customer"]],
    );
    const ran = (verdict?: "passed" | "failed") => ({
      content: "x",
      ...(verdict === undefined ? {} : { verdict }),
      startedAt: "2026-11-13T10:00:00.000Z",
      looks: 0,
    });
    cursor.record("other", ran("passed"));
    assert.deepEqual(cursor.runs, []);
    cursor.record("search-order-by-customer", ran("failed"));
    assert.equal(
      cursor.next(),
      "Next: look at the page at the failed step, fix the locator or the wait, then call run_test with the whole corrected file (failed runs: 1 of 3).",
    );
    cursor.record("search-order-by-customer", ran("passed"));
    assert.deepEqual([cursor.next(), cursor.failedRuns], ["Next: call propose_test.", 1]);
    cursor.record("search-order-by-customer", ran());
    cursor.record("search-order-by-customer", ran("failed"));
    assert.deepEqual([cursor.next(), cursor.failedRuns], ["Next: call propose_test with diagnosis.", 3]);
    cursor.close();
    assert.deepEqual([cursor.scenario?.id, cursor.rank, cursor.runs, placed], ["other", 2, [], ["search-order-by-customer", "other"]]);
    cursor.close();
    assert.deepEqual([cursor.scenario, cursor.path], [undefined, undefined]);
  });
});
