import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";
import { GLOBAL_SETUP, PLAYWRIGHT_CONFIG, PLAYWRIGHT_CONFIG_MARK, type PlannedScenario } from "@open-qa-stack/domain";
import { skeleton } from "../src/designer/scenario-sheet.ts";
import { withTags } from "../src/designer/scenario-tags.ts";
import {
  BRANCH,
  design,
  FakeTestRunner,
  git,
  KNOWLEDGE_BASE,
  messages,
  replies,
  repository,
  requestText,
  spec,
  TEST_ID,
  toolsOffered,
  valid,
  write,
  type Call,
  close,
} from "./designer-support.ts";

/** The API of the ledger, which lists one customer. */
let server: Server;
let ledgerApi: string;
beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(request.url === "/customers" ? { items: [{ id: "c1", name: "Ada" }] } : { error: "not found" }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address() as { port: number };
  ledgerApi = `http://127.0.0.1:${address.port}`;
});
afterAll(() => new Promise<void>((done) => server.close(() => done())));

/** The scenario of the API of the ledger the agent plans, as it submits it. */
const SUBMITTED = {
  id: "list-customers",
  title: "List the customers",
  intent: "Verifies that the ledger lists the customers it holds.",
  kind: "api",
  operation: { method: "GET", path: "/customers" },
  rule: "The ledger lists each customer it holds.",
  level: "functional",
  effect: "read",
  case: "nominal",
  application: "ledger",
  domain: "orders",
  feature: "listing",
  sources: [{ source: "ledger" }],
  data: [],
  steps: [
    { action: "List the customers", actions: [1], expects: [{ result: "Ada is listed", status: 200, values: [{ path: "items.0.name", value: "Ada" }] }] },
  ],
};

/** The same scenario as the plan keeps it: its step holds the code of its call. */
const KEPT: PlannedScenario = {
  ...(SUBMITTED as unknown as PlannedScenario),
  steps: [
    {
      action: "List the customers",
      code: ['const response1 = await request.get("customers");\nconst body1 = await response1.json().catch(() => undefined);'],
      expects: [{ result: "Ada is listed", shows: [], absent: [], elements: [], status: 200, values: [{ path: "items.0.name", value: "Ada" }] }],
    },
  ],
};

/** The call of the API the agent that plans makes, and the plan it submits. */
const CALL: Call = { id: "call", name: "ledger_call_api", arguments: { method: "GET", path: "/customers" } };
const PLAN: Call = { id: "plan", name: "propose_plan", arguments: { scenarios: [SUBMITTED] } };

describe("a design of the APIs", () => {
  it("calls the API of the ledger without a browser, and writes its test in the folder api, from the skeleton of the request fixture", async () => {
    const root = repository();
    // A test of the screens the repository has is no test of an API: the agent that plans is not told of it.
    mkdirSync(join(root, "apps/shop/tests/orders/listing"), { recursive: true });
    writeFileSync(join(root, "apps/shop/tests/orders/listing/list-orders.spec.ts"), spec("list-orders"));
    // Its Playwright configuration has a project for the tests of the API of the ledger.
    writeFileSync(join(root, "playwright.config.ts"), 'export default { projects: [{ name: "ledger-api", testDir: "apps/ledger/tests/api" }] };\n');
    git(root, "add", ".");
    git(root, "commit", "-qm", "A test of the screens");
    const content = skeleton(KEPT, false, { module: "../../../../../shared/fixtures.ts", applications: [] });
    const runner = new FakeTestRunner();
    // The harness ran the skeleton before the agent was called: the agent closes the scenario without sending the file.
    const { outcome, server: model } = await design(replies([[CALL], [PLAN], [PLAN], [], [close("c-list-customers")], []]), {
      root,
      runner,
      plan: false,
      api: true,
      ledgerApi,
    });
    assert.ok(outcome.ok, messages(outcome));
    const path = "apps/ledger/tests/api/orders/listing/list-customers.spec.ts";
    assert.deepEqual(
      outcome.tests.map((test) => [test.path, test.verdict]),
      [[path, "passed"]],
    );
    // The test run is the skeleton of the request fixture, its tags and its identifier written by the harness.
    assert.deepEqual(
      runner.runs.map((run) => run.content),
      [withTags(content, KEPT, TEST_ID)],
    );
    const offered = toolsOffered(model);
    // Each application that has an API is called by its tool, and no tool of the browser is offered.
    assert.ok(offered.includes("ledger_call_api") && offered.includes("shop_call_api"), offered.join(", "));
    assert.ok(!["shop_goto", "shop_click", "shop_snapshot"].some((name) => offered.includes(name)), offered.join(", "));
    const asked = requestText(model);
    assert.match(asked, /This plan is of the APIs alone/);
    assert.doesNotMatch(asked, /list-orders/);
  });

  it("does nothing, and says so, where no application has an API in the environment", async () => {
    const root = repository({ ...KNOWLEDGE_BASE, environment: "staging" });
    const { outcome } = await design(replies([]), { root, plan: false, api: true });
    assert.deepEqual([outcome.ok, outcome.tests, outcome.unstarted], [true, [], undefined]);
    assert.match(messages(outcome), /No test of an API was designed: no application has an API in the environment staging\./);
  });

  it("does no pass of the screens, and says so, where the APIs are tested apart and no application has a user interface", async () => {
    const { outcome } = await design(replies([]), { plan: false, apisApart: true, applications: ["ledger"] });
    assert.deepEqual([outcome.ok, outcome.tests], [true, []]);
    assert.match(messages(outcome), /No test of the screens was designed: no application has a user interface in the environment local\./);
  });

  it("plans the tests of the screens where the APIs are tested apart and an application has a user interface", async () => {
    const { outcome } = await design(replies(valid(3)), { apisApart: true });
    assert.deepEqual([outcome.ok, outcome.tests.length], [true, 3]);
  });

  it("writes no test of an API where the Playwright configuration has no project for them, and says what to add", async () => {
    const root = repository();
    writeFileSync(join(root, "playwright.config.ts"), 'export default { projects: [{ name: "ledger", testDir: "apps/ledger/tests" }] };\n');
    git(root, "add", ".");
    git(root, "commit", "-qm", "A configuration made before the projects of the APIs");
    const { outcome } = await design(replies([]), { root, plan: false, api: true, ledgerApi });
    assert.deepEqual([outcome.ok, outcome.tests, outcome.unstarted], [false, [], undefined]);
    assert.match(
      messages(outcome),
      /No test of an API was designed: the playwright\.config\.ts of the test repository has no project for the tests of an API, such as shop-api, so they would run with the address of the screens\./,
    );
  });

  it("brings up to date a configuration the harness wrote with the projects of the APIs and without their addresses for the tests of the screens, and keeps the one it writes now", async () => {
    for (const [before, updated] of [
      [PLAYWRIGHT_CONFIG.replace(/\n *\/\/ A test of the screens that prepares.*\n.*\n/, "\n"), true],
      // One written before the setup that resets the data is brought up to date too, with the setup.
      [PLAYWRIGHT_CONFIG.replace(/\n *\/\/ The data of each application whose.*\n.*\n/, "\n"), true],
      // So is one written before the journeys had a project of their own.
      [PLAYWRIGHT_CONFIG.replace(/\n *\/\/ The journeys that start in the application.*\n.*\n/, "\n"), true],
      [PLAYWRIGHT_CONFIG, false],
    ] as const) {
      const root = repository();
      writeFileSync(join(root, "playwright.config.ts"), before);
      git(root, "add", ".");
      git(root, "commit", "-qm", "A configuration the harness wrote");
      const content = skeleton(KEPT, false, { module: "../../../../../shared/fixtures.ts", applications: [] });
      const { outcome } = await design(replies([[CALL], [PLAN], [PLAN], [], ...write("list-customers", content)]), { root, plan: false, api: true, ledgerApi });
      assert.ok(outcome.ok, messages(outcome));
      assert.equal(git(root, "show", `${BRANCH}:playwright.config.ts`), PLAYWRIGHT_CONFIG.trimEnd());
      assert.equal(/brought up to date/.test(messages(outcome)), updated);
      if (updated) assert.equal(git(root, "show", `${BRANCH}:global-setup.ts`), GLOBAL_SETUP.trimEnd());
    }
  });

  it("brings a configuration the harness wrote before the projects of the APIs up to date, on the branch of the design, with its test", async () => {
    const root = repository();
    const before = `import { defineConfig } from "@playwright/test";\n\n${PLAYWRIGHT_CONFIG_MARK}\nexport default defineConfig({ projects: [] });\n`;
    writeFileSync(join(root, "playwright.config.ts"), before);
    git(root, "add", ".");
    git(root, "commit", "-qm", "A configuration the harness wrote before the projects of the APIs");
    const content = skeleton(KEPT, false, { module: "../../../../../shared/fixtures.ts", applications: [] });
    const { outcome } = await design(replies([[CALL], [PLAN], [PLAN], [], ...write("list-customers", content)]), { root, plan: false, api: true, ledgerApi });
    assert.ok(outcome.ok, messages(outcome));
    assert.equal(git(root, "show", `${BRANCH}:playwright.config.ts`), PLAYWRIGHT_CONFIG.trimEnd());
    assert.match(
      messages(outcome),
      /The playwright\.config\.ts of the test repository, which an earlier version of the harness wrote, is brought up to date on the branch of the design: each application that has an API gets a project for its tests, and its tests of the screens the address of that API; the data of each application whose environment gives a command to reset them are reset before each run, by global-setup\.ts; the journeys across applications that start in each application have a project of their own\./,
    );
  });
});
