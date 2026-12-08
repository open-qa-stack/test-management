import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, it } from "vitest";
import type { PlannedExpect, PlannedScenario, PlannedStep, TestRunner } from "@open-qa-stack/domain";
import { CharterCheck, resolveCharter } from "@open-qa-stack/harness";
import { moduleSyntax } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { apiTestErrors } from "../src/designer/api-test-gates.ts";
import { DesignCursor } from "../src/designer/design-cursor.ts";
import { MADE_UP } from "../src/designer/plan-proposal.ts";
import { scenarioSheet, skeleton } from "../src/designer/scenario-sheet.ts";
import { ScreenWatch } from "../src/designer/screen-watch.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";
import { TestProposals, type ProposalRules } from "../src/designer/test-proposals.ts";
import { writerInstructions, writerValues } from "../src/designer/writer-prompt.ts";

/** Types of `@playwright/test` that the skeleton of a test of an API uses. */
const PLAYWRIGHT_TYPES = `
export interface APIResponse { status(): number; url(): string; json(): Promise<any>; }
export interface TestInfo { attach(name: string, options: { body: string; contentType: string }): Promise<void>; }
type Options = { data?: unknown; params?: Record<string, string>; headers?: Record<string, string> };
export interface APIRequestContext {
  get(url: string, options?: Options): Promise<APIResponse>;
  post(url: string, options?: Options): Promise<APIResponse>;
  delete(url: string, options?: Options): Promise<APIResponse>;
}
type Body = (fixtures: { request: APIRequestContext }, testInfo: TestInfo) => Promise<void>;
export declare const test: ((title: string, details: { tag: string[] }, body: Body) => void) & { step<T>(title: string, body: () => Promise<T>): Promise<T> };
export declare const expect: (actual: unknown) => { toBe(value: unknown): void };
`;

const root = mkdtempSync(join(tmpdir(), "oqas-api-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
for (const [path, content] of Object.entries({
  "node_modules/@playwright/test/package.json": JSON.stringify({ name: "@playwright/test", version: "0.0.0", types: "index.d.ts" }),
  "node_modules/@playwright/test/index.d.ts": PLAYWRIGHT_TYPES,
})) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

/** An expect of a step of an API: the status its last call answered, and values of its body. */
const answered = (result: string, status: number, values: PlannedExpect["values"] = []): PlannedExpect => ({
  result,
  shows: [],
  absent: [],
  elements: [],
  status,
  values,
});

/** A step of an API, the code of its calls as the tool that calls the API returned it. */
const step = (action: string, code: readonly string[], expects: readonly PlannedExpect[]): PlannedStep => ({ action, code, expects });

const CREATE = step(
  "Create the customer",
  ['const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });\nconst body1 = await response1.json();'],
  [
    answered("The customer is created active", 201, [
      { path: "customer.active", value: true },
      { path: "items.0.id", value: "c1" },
    ]),
  ],
);
const READ = step(
  "Read the customer",
  ["const response2 = await request.get(`customers/${body1.id}`);\nconst body2 = await response2.json();"],
  [answered("It reads active", 200, [{ path: "customer.name", value: "Oqas Ada" }])],
);
const REMOVE = step("Remove the customer", ["const response3 = await request.delete(`customers/${body1.id}`);"], [answered("It is removed", 204)]);

/** A scenario of the API of the ledger that creates a customer, reads it, then removes it. */
const CREATING: PlannedScenario = {
  id: "create-customer",
  title: "Create a customer",
  intent: "Verifies that a customer created starts active.",
  kind: "api",
  operation: { method: "post", path: "/customers" },
  rule: "A customer created starts active.",
  level: "functional",
  effect: "write",
  case: "nominal",
  application: "ledger",
  domain: "customers",
  feature: "creation",
  sources: [{ source: "ledger-api" }],
  data: [],
  steps: [CREATE, READ, REMOVE],
};

describe("the skeleton of a test of an API", () => {
  it("takes the request fixture alone, asserts each status and each value, returns the bodies a later step reads, and removes what it created in a finally", async () => {
    const content = skeleton(CREATING, true);
    assert.equal(
      content,
      `import { expect, test } from "@playwright/test";

test("Create a customer", { tag: ["@level-functional","@domain-customers","@feature-creation","@app-ledger","@kind-api","@case-nominal","@data-write"] }, async ({ request }, testInfo) => {
  const { body1 } = await test.step("1. Create the customer", async () => {
    const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });
    const body1 = await response1.json();
    await testInfo.attach("1", { body: JSON.stringify({ method: "POST", url: response1.url(), status: response1.status(), body: body1 }), contentType: "application/json" });
    // Expect 1.1: The customer is created active.
    expect(response1.status()).toBe(201);
    expect(body1.customer.active).toBe(true);
    expect(body1.items[0].id).toBe("c1");
    return { body1 };
  });
  try {
    await test.step("2. Read the customer", async () => {
      const response2 = await request.get(\`customers/\${body1.id}\`);
      const body2 = await response2.json();
      await testInfo.attach("2", { body: JSON.stringify({ method: "GET", url: response2.url(), status: response2.status(), body: body2 }), contentType: "application/json" });
      // Expect 2.1: It reads active.
      expect(response2.status()).toBe(200);
      expect(body2.customer.name).toBe("Oqas Ada");
    });
  } finally {
    await test.step("3. Remove the customer", async () => {
      const response3 = await request.delete(\`customers/\${body1.id}\`);
      await testInfo.attach("3", { body: JSON.stringify({ method: "DELETE", url: response3.url(), status: response3.status() }), contentType: "application/json" });
      // Expect 3.1: It is removed.
      expect(response3.status()).toBe(204);
    });
  }
});
`,
    );
    // It compiles, and the charter has nothing against it.
    const charter = resolveCharter({ disable: [], add: [] });
    assert.ok(charter.ok);
    assert.deepEqual(await new CharterCheck({ repository: root, rules: charter.rules }).check({ path: "apps/ledger/tests/api/create.spec.ts", content }), []);
  });

  it("needs no finally when the step that removes follows the one that creates, bears @data-leaves for a scenario that leaves its data, and says what to do in a step without a call", () => {
    const direct = skeleton({ ...CREATING, steps: [CREATE, REMOVE] }, false, { module: "../../../fixtures.ts", applications: [] });
    assert.ok(direct.startsWith('import { expect, test } from "../../../fixtures.ts";'), direct);
    assert.doesNotMatch(direct, /try|finally/);
    const leaving = skeleton({ ...CREATING, leaves: "The API removes no customer.", steps: [CREATE, step("Note it", [], [answered("Nothing", 200)])] }, false);
    assert.ok(leaving.includes('"@data-write","@data-leaves"]'), leaving);
    assert.ok(leaving.includes("// Do: Note it. Copy the code lines the tool that calls the API returned.\n    // Expect 2.1: Nothing.\n  });"), leaving);
    // A body no later step reads stays in its step.
    assert.ok(leaving.includes('  await test.step("1. Create the customer", async () => {'), leaving);
  });

  it("writes once an assertion two expects of a step give, which the gate asks for once", async () => {
    const twice = { ...CREATING, steps: [CREATE, step(READ.action, READ.code, [...READ.expects, answered("It is found", 200)]), REMOVE] };
    const content = skeleton(twice, false);
    assert.ok(
      content.includes(
        [
          "      // Expect 2.1: It reads active.",
          "      expect(response2.status()).toBe(200);",
          '      expect(body2.customer.name).toBe("Oqas Ada");',
          "      // Expect 2.2: It is found.",
          "    });",
        ].join("\n"),
      ),
      content,
    );
    const kept = await moduleSyntax(content);
    assert.ok(kept.ok);
    assert.deepEqual(apiTestErrors(kept.outline, content, twice), []);
    const dropped = await moduleSyntax(content.replace("      expect(response2.status()).toBe(200);\n", ""));
    assert.ok(dropped.ok);
    assert.deepEqual(
      apiTestErrors(dropped.outline, content, twice).map((refusal) => refusal.remedy),
      Array.from({ length: 2 }, () =>
        ["Step 2 must hold all of these, after its calls:", "expect(response2.status()).toBe(200);", 'expect(body2.customer.name).toBe("Oqas Ada");'].join(
          "\n",
        ),
      ),
    );
  });
});

describe("the sheet of a scenario of an API", () => {
  it("names the operation and the business rule, and why it leaves its data", () => {
    const told = scenarioSheet(new DesignCursor({ scenarios: [{ ...CREATING, leaves: "The API removes\nno customer." }] }, () => "x.spec.ts"), false);
    assert.deepEqual(told.split("\n").slice(1, 4), [
      "Intent: Verifies that a customer created starts active.",
      "Operation: POST /customers. Rule: A customer created starts active.",
      "Leaves its data: The API removes no customer.",
    ]);
  });
});

describe("the writer of a test of an API", () => {
  it("is told to copy the calls and the assertions, to take the request fixture alone, and to fix a failed run from what the API answered", () => {
    const told = writerInstructions("page-objects", true);
    assert.ok(
      told.includes(
        "Copy the import, the calls, the lines that attach what they exchanged and the assertions of the sheet exactly, and take the request fixture alone, never page, context or browser;",
      ),
    );
    assert.ok(
      told.includes("3. If the run failed, read what the API answered at the failed step, then fix the form of a call or of an assertion; nothing else."),
    );
    assert.ok(told.includes("- Assert the status and the values of each answer the sheet names, as the skeleton does."));
    assert.equal(writerValues("fixtures").asserting, "Assert with await expect(locator), as the skeleton does.");
  });
});

describe("the gates of a test of an API", () => {
  const STARTED = "2026-11-28T10:00:00.000Z";
  const runner = (verdict: "passed" | "failed"): TestRunner => ({
    run: async (test) => ({
      startedAt: STARTED,
      tests: [
        {
          id: test.path,
          verdict,
          reason: verdict === "passed" ? "Every attempt passed." : "Error: expected 201, received 400",
          failedStep: "1. Create the customer",
        },
      ],
    }),
  });
  const rules = (verdict: "passed" | "failed"): ProposalRules => ({
    repositoryRoot: root,
    appsDir: "apps",
    testsDir: "tests",
    addresses: [],
    variables: ["OQAS_ENVIRONMENT", "SHOP_USERNAME", "SHOP_PASSWORD"],
    secrets: [],
    runner: runner(verdict),
    packages: ["@playwright/test"],
    screenshots: false,
    now: () => new Date("2026-11-28T11:00:00.000Z"),
    newId: () => "5e1f0a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
  });
  const opened = (verdict: "passed" | "failed") => {
    const proposals = new TestProposals(rules(verdict), new Journal(), { scenarios: [CREATING] });
    proposals.begin({ screens: new ScreenWatch([], []), reads: new SourceWatch([], [], []) });
    return proposals;
  };
  const run = (proposals: TestProposals, content: string) => proposals.trialTool().execute({ content }) as Promise<unknown>;
  const content = skeleton(CREATING, false);

  it("places the test in the folder api of the application, runs its skeleton, and says how to fix a run that failed from what the API answered", async () => {
    const proposals = opened("failed");
    assert.match(proposals.sheet!, /\nFile: apps\/ledger\/tests\/api\/customers\/creation\/create-customer\.spec\.ts\n/);
    assert.match(
      String(await run(proposals, content)),
      /Next: read what the API answered at the failed step, fix the call or the form of the assertion, then call run_test with the whole corrected file \(failed runs: 1 of 3\)\.$/,
    );
  });

  it("refuses a test that opens a browser, and one that drops a status or a value the plan expects; any matcher of equality and any name holds", async () => {
    const proposals = opened("passed");
    const browsing = String(
      ((await run(proposals, content.replace("async ({ request }, testInfo)", "async ({ request, page: tab }, testInfo)"))) as { error: string }).error,
    );
    assert.match(browsing, /Refused \(TEST-BROWSER\): the test takes page: a test of an API calls it with the request fixture alone/);
    const dropped = String(
      (
        (await run(
          proposals,
          content
            .replace('    expect(body1.items[0].id).toBe("c1");\n', "")
            .replace("expect(response2.status()).toBe(200);", "expect(response2.status()).toBe(201);"),
        )) as {
          error: string;
        }
      ).error,
    );
    assert.match(
      dropped,
      /Refused \(TEST-ANSWER\): step 1 must assert expect\(body1\.items\[0\]\.id\)\.toBe\("c1"\); expect 1\.1 of the plan names it \(The customer is created active\)\./,
    );
    assert.match(dropped, /Refused \(TEST-ANSWER\): step 2 must assert expect\(response2\.status\(\)\)\.toBe\(200\);/);
    const equal = content.replace("expect(body1.customer.active).toBe(true);", "expect( body1.customer.active ).toStrictEqual(true)");
    assert.match(String(await run(proposals, equal)), /^Run of the file: passed\./);
    // The test may name the response and the body of a call as it likes.
    const renamed = content.replace(/\bbody1\b/g, "created").replace(/\bresponse1\b/g, "createdResponse");
    assert.match(String(await run(proposals, renamed)), /^Run of the file: passed\./);
  });

  it("asserts a list that holds nothing by what it holds, which toBe would never find", async () => {
    const listing: PlannedScenario = {
      ...CREATING,
      steps: [step("List the orders", READ.code, [answered("No order is listed", 200, [{ path: "orders", value: [] }])])],
    };
    const content = skeleton(listing, false);
    assert.match(content, /\n {4}expect\(body2\.orders\)\.toEqual\(\[\]\);\n/);
    const errors = async (text: string) => {
      const syntax = await moduleSyntax(text);
      assert.ok(syntax.ok);
      return apiTestErrors(syntax.outline, text, listing).map((refusal) => refusal.message.split(" expect 1.1")[0]);
    };
    assert.deepEqual(await errors(content), []);
    assert.deepEqual(await errors(content.replace("toEqual([])", "toStrictEqual([])")), []);
    assert.deepEqual(await errors(content.replace("toEqual([])", "toBe([])")), ["step 1 must assert expect(body2.orders).toEqual([]);"]);
  });

  it("lets a scenario that writes expect a made-up value through the name the test made it unique with, and only such a value", async () => {
    const inventing: PlannedScenario = { ...CREATING, data: [{ value: "Oqas Ada", from: MADE_UP }] };
    const unique = skeleton(inventing, false).replace('expect(body2.customer.name).toBe("Oqas Ada");', "expect(body2.customer.name).toBe(name);");
    const syntax = await moduleSyntax(unique);
    assert.ok(syntax.ok);
    assert.deepEqual(apiTestErrors(syntax.outline, unique, inventing), []);
    const templated = await moduleSyntax(unique.replace("toBe(name)", "toBe(`Oqas Ada ${stamp}`)"));
    assert.ok(templated.ok);
    assert.deepEqual(apiTestErrors(templated.outline, unique, inventing), []);
    const other = await moduleSyntax(unique.replace("toBe(name)", 'toBe("Oqas Bob")'));
    assert.ok(other.ok);
    assert.match(apiTestErrors(other.outline, unique, inventing)[0]!.message, /through the name that holds it\.$/);
    const reading = { ...inventing, effect: "read" as const };
    assert.match(
      apiTestErrors(syntax.outline, unique, reading)[0]!.message,
      /must assert expect\(body2\.customer\.name\)\.toBe\("Oqas Ada"\); .*with diagnosis\.$/,
    );
  });

  it("leaves a step the test lacks, and one that makes no call, to the gates of every test", async () => {
    const lacking = content.replace('"2. Read the customer"', '"Read the customer"');
    assert.match(String(((await run(opened("passed"), lacking)) as { error: string }).error), /Refused \(TEST-STEPS\)/);
    const silent = { ...CREATING, steps: [step("Note it", [], [answered("Nothing", 200)])] };
    const syntax = await moduleSyntax(skeleton(silent, false));
    assert.ok(syntax.ok);
    assert.deepEqual(apiTestErrors(syntax.outline, "", silent), []);
  });
});
