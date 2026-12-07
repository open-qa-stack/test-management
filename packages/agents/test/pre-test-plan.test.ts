import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Application, ToolDefinition } from "@open-qa-stack/domain";
import { apiTools } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { PlanProposal, type SubmittedScenario, type SubmittedStep } from "../src/designer/plan-proposal.ts";
import { ScreenWatch } from "../src/designer/screen-watch.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";

/** The desk: screens, and an API that creates and removes customers, explored where it may write. */
const DESK: Application = {
  id: "desk",
  name: "Desk",
  type: "web-and-api",
  authentication: { method: "none" },
  environments: [{ name: "local", uiUrl: "http://desk.test", exploration: "read-write", apis: [{ name: "core", baseUrl: "http://desk.test/api" }] }],
};

/** What the API of the desk answers, by method and path. */
const ANSWERS: Record<string, { status: number; body: unknown }> = {
  "POST /api/customers": { status: 201, body: { customerId: "c9", name: "Oqas Ada" } },
  "DELETE /api/customers/c9": { status: 204, body: null },
  "GET /api/customers/zz": { status: 404, body: { error: "Not Found" } },
};

/** The line of code the tool that opens the customers returns. */
const OPENED = 'await page.goto("/customers");';
/** The line of code the tool that clicks returns. */
const CLICKED = 'await page.getByRole("button", { name: "Refresh", exact: true }).click();';
/** The lines of code of the call that creates the customer, as the tool that calls the API returns them for the action 1. */
const CREATED =
  'const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });\nconst body1 = await response1.json().catch(() => undefined);';

/** A proposal of a plan of the screens of the desk, after the actions given, browser and API alike. */
async function explored(...actions: ({ tool: "goto" | "click" } | { tool: "call_api"; method: string; path: string; body?: unknown })[]) {
  const send = async (url: URL | string, init?: RequestInit): Promise<Response> => {
    const answer = ANSWERS[`${init!.method} ${new URL(url).pathname}`]!;
    return new Response(answer.body === null ? null : JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
  const browser = (action: string, execute: () => unknown): ToolDefinition => ({
    name: `desk_${action}`,
    description: action,
    parameters: { type: "object" },
    execute: async () => execute(),
  });
  let screens: ScreenWatch | undefined;
  const tools = [
    browser("goto", () => ({ url: "/customers", code: OPENED })),
    browser("snapshot", () => ({ page: '- heading "Customers"\n- row "Oqas Ada"', truncated: false })),
    browser("click", () => ({ code: CLICKED })),
    browser("fill", () => ({ code: 'await page.getByRole("textbox", { name: "Name", exact: true }).fill("Oqas Ada");' })),
    browser("select_option", () => ({ code: 'await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Active");' })),
    browser("check", () => ({ code: 'await page.getByRole("checkbox", { name: "Active", exact: true }).check();' })),
    ...apiTools([DESK], { environment: "local", env: {}, fetch: send as typeof fetch, number: () => screens!.nextNumber() }),
  ];
  screens = new ScreenWatch(["desk"], tools);
  for (const { tool, ...args } of actions)
    await screens
      .tools()
      .find((candidate) => candidate.name === `desk_${tool}`)!
      .execute(args);
  const proposal = new PlanProposal(
    {
      sources: ["desk"],
      applications: ["desk"],
      domains: ["customers"],
      levels: ["functional"],
      secrets: [],
      addresses: [],
      review: { review: async () => ({ accepted: true }) },
      screens,
      reads: new SourceWatch([], [], []),
    },
    new Journal(),
  );
  return proposal;
}

/** The scenario of the desk that finds on its screens a customer it created through the API, then removes it. */
const scenario = (changes: Partial<SubmittedScenario> = {}): SubmittedScenario => ({
  id: "find-created-customer",
  title: "A customer created shows in the list",
  intent: "Verifies that the list of the customers shows one just created.",
  kind: "functional",
  level: "functional",
  case: "nominal",
  effect: "write",
  application: "desk",
  domain: "customers",
  feature: "customer-list",
  sources: [{ source: "desk" }],
  data: [{ value: "Oqas Ada", from: "made-up" }],
  steps: [
    { action: "Create the customer Oqas Ada through the API", actions: [1], expects: [] },
    { action: "Open the customers", actions: [2], expects: [{ result: "The customer shows", shows: ["Oqas Ada"], absent: [] }] },
    { action: "Remove the customer through the API", actions: [3], restores: true, expects: [] },
  ],
  ...changes,
});

/** A step that cites actions and expects nothing. */
const step = (action: string, actions: number[], restores?: true): SubmittedStep => ({ action, actions, expects: [], ...(restores ? { restores } : {}) });

/** Submits the scenarios, then says the brief is covered once the harness asks what is left. */
async function submit(proposal: PlanProposal, ...scenarios: SubmittedScenario[]): Promise<unknown> {
  let answer = await proposal.tool().execute({ scenarios });
  for (let asks = 0; asks < 2 && typeof answer === "string" && answer.startsWith("The plan is not closed yet."); asks++)
    answer = await proposal.tool().execute({ scenarios: [] });
  return answer;
}

const CREATE = { tool: "call_api", method: "POST", path: "/customers", body: { name: "Oqas Ada" } } as const;
const REMOVE = { tool: "call_api", method: "DELETE", path: "/customers/{{1.customerId}}" } as const;

describe("a test of the screens that prepares its data through the API", () => {
  it("keeps the calls it cites, each line traced as a call of the API, on no tab and no other application", async () => {
    const proposal = await explored(CREATE, { tool: "goto" }, REMOVE);
    const answer = await submit(proposal, scenario());
    assert.ok(proposal.accepted !== undefined, JSON.stringify(answer));
    const [created, opened, removed] = proposal.accepted.scenarios[0]!.steps;
    assert.deepEqual(created!.code, [CREATED]);
    assert.deepEqual(created!.lines, [{ application: "desk", code: CREATED, api: true }]);
    assert.equal(opened!.lines![0]!.api, undefined);
    assert.deepEqual([removed!.restores, removed!.lines![0]!.api, "application" in removed!], [true, true, false]);
    assert.equal(proposal.accepted.scenarios[0]!.applications, undefined);
  });

  it("takes a value a call sent as made up by the test only when no screen showed it before the call", async () => {
    const proposal = await explored({ tool: "goto" }, CREATE, { tool: "goto" }, REMOVE);
    const answer = await submit(
      proposal,
      scenario({ steps: [step("Create the customer", [2]), { ...scenario().steps[1]!, actions: [3] }, step("Remove it", [4], true)] }),
    );
    assert.match(
      String((answer as { error: string }).error),
      /Refused \(PLAN-MADE-UP\): scenario find-created-customer gives "Oqas Ada" as made-up, and desk showed it before you typed it/,
    );
  });

  it("refuses a call that did not succeed: a preparation succeeds, and what an API answers to a wrong call is for a test of the API", async () => {
    const proposal = await explored({ tool: "call_api", method: "GET", path: "/customers/zz" }, { tool: "goto" });
    const answer = await submit(proposal, scenario({ effect: "read", steps: [step("Read the customer zz", [1]), scenario().steps[1]!] }));
    assert.match(
      String((answer as { error: string }).error),
      /Refused \(PLAN-CALL\): scenario find-created-customer, step 1, cites the call 1 \(GET \/customers\/zz\), which answered 404: a call of a test of the screens prepares its data or puts them back, and succeeds\./,
    );
  });

  it("refuses a scenario said to only read that cites a call that writes", async () => {
    const proposal = await explored(CREATE, { tool: "goto" });
    const answer = await submit(proposal, scenario({ effect: "read", steps: scenario().steps.slice(0, 2) }));
    assert.match(
      String((answer as { error: string }).error),
      /Refused \(PLAN-EFFECT\): scenario find-created-customer is said to only read the data of the environment, and it cites the call 1 \(POST \/customers\), which creates, changes or removes some\. Give it the effect write/,
    );
  });

  it("holds the first action on a screen, after the calls, to opening an address", async () => {
    const proposal = await explored(CREATE, { tool: "click" });
    const answer = await submit(proposal, scenario({ steps: [step("Create the customer", [1]), step("Refresh the list", [2])] }));
    assert.match(
      String((answer as { error: string }).error),
      /Refused \(PLAN-START\): scenario find-created-customer starts with the action 2 \(await page\.getByRole\("button", \{ name: "Refresh", exact: true \}\)\.click\(\);\), which opens no address/,
    );
  });
});
