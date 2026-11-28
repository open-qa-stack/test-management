import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Application, ToolDefinition } from "@open-qa-stack/domain";
import { apiTools } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { PlanProposal, type SubmittedScenario, type SubmittedStep } from "../src/designer/plan-proposal.ts";
import { ScreenWatch } from "../src/designer/screen-watch.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";

/** The ledger: an API alone, explored where it may write. */
const LEDGER: Application = {
  id: "ledger",
  name: "Ledger",
  type: "api",
  authentication: { method: "none" },
  environments: [{ name: "local", exploration: "read-write", apis: [{ name: "core", baseUrl: "http://ledger.test" }] }],
};

/** What the ledger answers, by method and path. */
const ANSWERS: Record<string, { status: number; body: unknown }> = {
  "GET /customers/c1": { status: 200, body: { customerId: "c1", name: "Ada", status: "ACTIVE", tags: ["vip"] } },
  "GET /customers/zz": { status: 404, body: { error: "Not Found", message: "No customer zz" } },
  "POST /customers": { status: 201, body: { customerId: "c2", status: "NEW" } },
};

/** A proposal of a plan of the ledger API, after the calls given, and the watch that numbered them. */
async function called(...calls: { method: string; path: string; body?: unknown }[]) {
  const send = async (url: URL | string, init?: RequestInit): Promise<Response> => {
    const answer = ANSWERS[`${init!.method} ${new URL(url).pathname}`]!;
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
  let screens: ScreenWatch | undefined;
  const tools = apiTools([LEDGER], { environment: "local", env: {}, fetch: send as typeof fetch, number: () => screens!.nextNumber() });
  screens = new ScreenWatch(["ledger"], tools);
  const call = (args: object) => (screens.tools().find((tool) => tool.name === "ledger_call_api") as ToolDefinition).execute(args);
  for (const args of calls) await call(args);
  const proposal = new PlanProposal(
    {
      sources: ["ledger", "core-api"],
      applications: ["ledger"],
      domains: ["customers"],
      levels: ["functional"],
      secrets: [],
      addresses: [],
      review: { review: async () => ({ accepted: true }) },
      api: true,
      screens,
      reads: new SourceWatch([], [], []),
    },
    new Journal(),
  );
  return { proposal, screens, call };
}

/** A step of the ledger: the calls it cites, and what it expects of the last. */
const step = (actions: number[], status: number, values: { path: string; value: string | number | boolean | null }[] = []): SubmittedStep =>
  ({ action: "Read the customer", actions, expects: [{ result: "The customer answers", status, values }] }) as unknown as SubmittedStep;

/** A scenario of the ledger API, reading the customer c1 by default. */
const scenario = (changes: Partial<SubmittedScenario> = {}): SubmittedScenario =>
  ({
    id: "read-customer",
    title: "Read a customer",
    intent: "Verifies that a customer is read by its identifier.",
    kind: "api",
    level: "functional",
    case: "nominal",
    effect: "read",
    application: "ledger",
    domain: "customers",
    feature: "customer-reading",
    operation: { method: "GET", path: "/customers/{customerId}" },
    rule: "A customer read by its identifier tells its name and its status.",
    sources: [{ source: "core-api" }],
    data: [],
    steps: [step([1], 200, [{ path: "name", value: "Ada" }])],
    ...changes,
  }) as SubmittedScenario;

/** What the harness answers to a plan. */
const submitted = async (proposal: PlanProposal, ...scenarios: SubmittedScenario[]) =>
  (await proposal.tool().execute({ scenarios })) as string | { error: string };
/** The codes of the gates a plan was refused for. */
const codes = (told: string | { error: string }) => (typeof told === "string" ? [] : [...told.error.matchAll(/\((API-[A-Z]+)\)/g)].map((match) => match[1]));

describe("the plan of a pass of the API", () => {
  it("asks for scenarios of an API: the operation, the business rule, the case among three, and the status and the values of each step", async () => {
    const { proposal } = await called();
    const tool = proposal.tool();
    assert.match(tool.description, /^Submits the test plan of the API, /);
    const item = (tool.parameters as { properties: { scenarios: { items: { properties: Record<string, { enum?: string[] }>; required: string[] } } } })
      .properties.scenarios.items;
    assert.deepEqual([item.properties["kind"]!.enum, item.properties["case"]!.enum], [["api"], ["nominal", "alternative", "negative"]]);
    assert.ok(item.required.includes("operation") && item.required.includes("rule"));
    const steps = item.properties["steps"] as unknown as { items: { properties: Record<string, { items?: { required: string[] } }> } };
    assert.equal(steps.items.properties["restores"], undefined);
    assert.deepEqual(steps.items.properties["expects"]!.items!.required, ["result", "status", "values"]);
  });

  it("numbers a call among the actions, and keeps what it answered; a call refused is no action", async () => {
    const { screens, call } = await called({ method: "GET", path: "/customers/c1" });
    assert.match(String(((await call({ method: "GET", path: "/x/{{9.id}}" })) as { error: string }).error), /^Nothing was sent/);
    await call({ method: "POST", path: "/customers", body: { name: "Oqas Ada" } });
    assert.deepEqual(
      screens.actions("ledger").map(({ number, tool, answer }) => [number, tool, answer?.method, answer?.status]),
      [
        [1, "call_api", "GET", 200],
        [2, "call_api", "POST", 201],
      ],
    );
    assert.equal(screens.nextNumber(), 3);
  });

  it("refuses a step that cites no call, or a number no call of its API returned", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const told = await submitted(proposal, scenario({ steps: [step([], 200), step([7], 200)] }));
    assert.deepEqual(codes(told), ["API-CALLS", "API-CALLS"]);
    assert.match(
      (told as { error: string }).error,
      /step 1, "Read the customer", cites no call: .*step 2, "Read the customer", cites 7, which no call of ledger_call_api returned/s,
    );
  });

  it("refuses a status or a value the last call of the step did not answer, and says what it answered", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const told = await submitted(
      proposal,
      scenario({
        steps: [
          step([1], 201, [
            { path: "name", value: "Bob" },
            { path: "address.city", value: "Bern" },
            { path: "tags.0", value: "vip" },
          ]),
        ],
      }),
    );
    assert.deepEqual(codes(told), ["API-ANSWER", "API-ANSWER", "API-ANSWER"]);
    const error = (told as { error: string }).error;
    assert.match(error, /expects the status 201, and the last call of the step answered 200/);
    assert.match(error, /expects "Bob" at name, and the body the last call of the step answered holds "Ada" there/);
    assert.match(error, /expects "Bern" at address\.city, .* holds nothing there/);
  });

  it("refuses a scenario none of whose calls was made on its operation, a case its last status belies, and one without a rule or a value", async () => {
    // Each plan goes to a proposal of its own: one that refused the same reason thrice tells it otherwise.
    const told = async (changes: Partial<SubmittedScenario>) =>
      submitted((await called({ method: "GET", path: "/customers/c1" }, { method: "GET", path: "/customers/zz" })).proposal, scenario(changes));
    const refused = async (changes: Partial<SubmittedScenario>) => codes(await told(changes));
    assert.deepEqual(await refused({ operation: { method: "POST", path: "/customers" } }), ["API-OPERATION"]);
    assert.deepEqual(await refused({ case: "negative" }), ["API-CASE"]);
    assert.deepEqual(await refused({ case: "alternative", steps: [step([2], 404, [{ path: "error", value: "Not Found" }])] }), ["API-CASE"]);
    assert.deepEqual(await refused({ rule: "  " }), ["API-RULE"]);
    assert.deepEqual(await refused({ steps: [step([1], 200)] }), ["API-RULE"]);
    assert.match(((await told({ rule: " " })) as { error: string }).error, /names no business rule/);
    assert.match(((await told({ steps: [step([1], 200)] })) as { error: string }).error, /expects no value of a body/);
  });

  it("keeps a negative scenario that ends on the error the API answers, and writes each step from the calls it cites", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/zz" });
    const negative = scenario({
      id: "unknown-customer",
      case: "negative",
      steps: [step([1], 404, [{ path: "message", value: "No customer zz" }])],
    });
    const told = await submitted(proposal, negative);
    assert.equal(typeof told, "string", JSON.stringify(told));
  });
});
