import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { FinalToolResult, type Application, type ToolDefinition } from "@open-qa-stack/domain";
import { apiTools } from "@open-qa-stack/tools";
import { Journal } from "../src/common/journal.ts";
import { PlanProposal, type SubmittedScenario, type SubmittedStep } from "../src/designer/plan-proposal.ts";
import { ScreenWatch } from "../src/designer/screen-watch.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";
import type { StateJudge } from "../src/designer/state-bound.ts";

/** The ledger: an API alone, explored where it may write. */
const LEDGER: Application = {
  id: "ledger",
  name: "Ledger",
  type: "api",
  authentication: { method: "form", accounts: [{ name: "demo", usernameEnv: "LEDGER_USER", passwordEnv: "LEDGER_PASSWORD" }] },
  environments: [{ name: "local", exploration: "read-write", apis: [{ name: "core", baseUrl: "http://ledger.test" }] }],
};

/** What the ledger answers, by method and path. */
const ANSWERS: Record<string, { status: number; body: unknown }> = {
  "GET /customers": {
    status: 200,
    body: [
      { customerId: "c1", name: "Ada" },
      { customerId: "c9", name: "Bob" },
    ],
  },
  "GET /customers/c1": { status: 200, body: { customerId: "c1", name: "Ada", status: "ACTIVE", tags: ["vip"], orders: [] } },
  "GET /customers/zz": { status: 404, body: { error: "Not Found", message: "No customer zz" } },
  "POST /customers": { status: 201, body: { customerId: "c2", status: "NEW" } },
  "PATCH /customers/c2": { status: 200, body: { customerId: "c2", status: "ACTIVE" } },
  "PATCH /customers/c1": { status: 200, body: { customerId: "c1", status: "ACTIVE" } },
  "PATCH /customers/zz": { status: 404, body: { error: "Not Found", message: "No customer zz" } },
  "DELETE /customers/c2": { status: 204, body: null },
  // A body longer than what the model is given of an answer, its status after what is cut.
  "GET /customers/c7": { status: 200, body: { customerId: "c7", notes: "x".repeat(20_000), status: "ACTIVE" } },
  "POST /auth": { status: 200, body: { token: "t1" } },
  "PUT /orders/o1": { status: 200, body: { orderId: "o1" } },
  "DELETE /orders/o1": { status: 204, body: null },
  "PUT /customers/c2": { status: 200, body: { customerId: "c2", status: "NEW" } },
  // A second rejection the server fails on, where the rule refuses it.
  "POST /customers/c1/rejection": { status: 500, body: { error: "Internal Server Error", trace: "at Ledger.reject" } },
};

/** A proposal of a plan of the ledger API, after the calls given, and the watch that numbered them. */
async function called(...calls: { method: string; path: string; body?: unknown }[]) {
  return judgedBy(undefined, ...calls);
}

/** As `called`, the results bound to the state of the data judged by the judge given. */
async function judgedBy(stateJudge: StateJudge | undefined, ...calls: { method: string; path: string; body?: unknown }[]) {
  // The clock of the ledger tells another time at each call, beside a zone that stays.
  let ticks = 0;
  const send = async (url: URL | string, init?: RequestInit): Promise<Response> => {
    const at = `${init!.method} ${new URL(url).pathname}`;
    ticks += 1;
    const answer =
      at === "GET /clock"
        ? { status: 200, body: { zone: "UTC", now: `10:00:0${ticks}`, last: { at: ticks }, log: Array.from({ length: ticks }, () => "tick") } }
        : at === "GET /tick"
          ? { status: 200, body: `tick ${ticks}` }
          : ANSWERS[at]!;
    return new Response(answer.body === null ? null : JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
  let screens: ScreenWatch | undefined;
  const tools = apiTools([LEDGER], {
    environment: "local",
    env: { LEDGER_USER: "ada", LEDGER_PASSWORD: "s3cret" },
    fetch: send as typeof fetch,
    number: () => screens!.nextNumber(),
  });
  screens = new ScreenWatch(["ledger"], tools);
  const call = (args: object) => (screens.tools().find((tool) => tool.name === "ledger_call_api") as ToolDefinition).execute(args);
  for (const args of calls) await call(args);
  const journal = new Journal();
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
      ...(stateJudge === undefined ? {} : { stateJudge }),
      screens,
      reads: new SourceWatch([], [], []),
    },
    journal,
  );
  return { proposal, screens, call, journal };
}

/** A step of the ledger: the calls it cites, and what it expects of the last. */
const step = (actions: number[], status: number, values: { path: string; value: string | number | boolean | null | [] }[] = []): SubmittedStep =>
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
/** What the harness answers a call that closes the plan: the result ends the turn, and the model is not called again. */
const closing = (answer: unknown): string => {
  assert.ok(answer instanceof FinalToolResult, `the plan is not closed: ${JSON.stringify(answer)}`);
  return answer.value as string;
};
/** What the harness answered, refused or not. */
const text = (told: string | { error: string }) => (typeof told === "string" ? told : told.error);
/** The codes of the gates a plan was refused for. */
const codes = (told: string | { error: string }) => (typeof told === "string" ? [] : [...told.error.matchAll(/\((API-[A-Z]+)\)/g)].map((match) => match[1]));

describe("the plan of a pass of the API", () => {
  it("refuses a server error expected, and lets a call the server failed on expect the status the rule fixes, alone", async () => {
    const { proposal } = await called({ method: "POST", path: "/customers/c1/rejection", body: {} });
    const rejecting = (status: number, values: Parameters<typeof step>[2] = [], changes: Partial<SubmittedScenario> = {}) =>
      scenario({
        id: "reject-twice",
        case: "negative",
        operation: { method: "POST", path: "/customers/{customerId}/rejection" },
        rule: "A customer rejected already cannot be rejected again.",
        steps: [step([1], status, values)],
        ...changes,
      });
    const kept = text(await submitted(proposal, rejecting(500)));
    assert.match(kept, /\(API-SERVER\)/);
    assert.match(kept, /expects the status 500, a failure of the server: a test never expects one/);
    // The status the rule fixes: the test fails on the application, and its body holds no rule.
    assert.deepEqual(codes(await submitted(proposal, rejecting(409, [{ path: "error", value: "Internal Server Error" }]))), ["API-ANSWER"]);
    assert.match(
      text(await submitted(proposal, rejecting(409, [{ path: "error", value: "Internal Server Error" }]))),
      /a call the server failed on, with the status 500/,
    );
    // Its case is judged by that status.
    assert.deepEqual(codes(await submitted(proposal, rejecting(409))), []);
    assert.deepEqual(codes(await submitted(proposal, rejecting(409, [], { case: "nominal" }))), ["API-CASE", "API-RULE"]);
  });

  it("notes the tests of a plan accepted on the records their calls name, and warns an agent that changes one later", async () => {
    const { proposal, screens, call } = await called({ method: "GET", path: "/customers/c1" });
    await submitted(proposal, scenario());
    assert.match(closing(await submitted(proposal)), /^The plan was accepted with 1 scenario: /);
    assert.deepEqual(
      screens.ledger.changes().map(({ collection, identifier, state, users }) => [collection, identifier, state, users]),
      [["customers", "c1", "native", [{ scenario: "read-customer", title: "Read a customer" }]]],
    );
    const changed = (await call({ method: "PATCH", path: "/customers/c1", body: { status: "ACTIVE" } })) as { warning?: string };
    assert.match(changed.warning!, /^PATCH \/customers\/c1 changes customers\/c1, which the test "Read a customer" relies on/);
    // A record no test relies on is changed without a word.
    assert.equal(((await call({ method: "PATCH", path: "/customers/zz", body: {} })) as { warning?: string }).warning, undefined);
    assert.equal(((await call({ method: "POST", path: "/customers", body: { name: "Cy" } })) as { warning?: string }).warning, undefined);
    assert.deepEqual(screens.made.createdBy(screens, 4), [{ session: screens, action: 4, collection: "customers", field: "customerId", identifier: "c2" }]);
  });

  it("asks for scenarios of an API: the operation, the business rule, the case among three, and the status and the values of each step", async () => {
    const { proposal } = await called();
    const tool = proposal.tool();
    assert.match(tool.description, /^Submits the test plan of the API, /);
    const item = (tool.parameters as { properties: { scenarios: { items: { properties: Record<string, { enum?: string[] }>; required: string[] } } } })
      .properties.scenarios.items;
    assert.deepEqual(item.properties["case"]!.enum, ["nominal", "alternative", "negative"]);
    // The kind is the harness's to write, and the rule is taken where the agent wrote it: the schema asks for neither.
    assert.equal(item.properties["kind"]!.enum, undefined);
    assert.ok(item.required.includes("operation") && !item.required.includes("kind") && !item.required.includes("rule"));
    assert.ok("rule" in (item.properties["operation"] as unknown as { properties: object }).properties);
    const steps = item.properties["steps"] as unknown as { items: { properties: Record<string, { items?: { required: string[] } }> } };
    assert.equal(steps.items.properties["restores"], undefined);
    assert.deepEqual(steps.items.properties["expects"]!.items!.required, ["result", "status", "values"]);
  });

  it("puts in its place what a scenario gives elsewhere: its kind, whatever it says, and the rule written in its operation", async () => {
    const { kind: _kind, rule, ...bare } = scenario();
    // The plan asks no kind of a scenario of an API: one that gives none is of the kind api, as is one that gives another.
    const nested = { ...bare, operation: { ...bare.operation!, rule: rule! } };
    // A rule the scenario gives in its place is its rule, whatever its operation holds.
    const both = { ...scenario(), kind: "functional", operation: { ...bare.operation!, rule: "Another rule." } };
    for (const given of [nested, both]) {
      const { proposal } = await called({ method: "GET", path: "/customers/c1" });
      await proposal.tool().execute({ scenarios: [given] });
      await proposal.tool().execute({ scenarios: [] });
      assert.deepEqual(
        proposal.accepted?.scenarios.map((kept) => [kept.kind, kept.operation, kept.rule]),
        [["api", bare.operation, rule]],
      );
    }
    // A scenario that gives its rule nowhere is refused by the gates, which say what to give.
    const { proposal: other } = await called({ method: "GET", path: "/customers/c1" });
    const told = (await other.tool().execute({ scenarios: [bare] })) as { error: string };
    assert.match(told.error, /^Refused \(API-RULE\): scenario read-customer names no business rule: /);
  });

  it("takes an empty list for the value of a list that holds nothing", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const value = (
      proposal.tool().parameters as {
        properties: {
          scenarios: {
            items: {
              properties: {
                steps: { items: { properties: { expects: { items: { properties: { values: { items: { properties: { value: object } } } } } } } } };
              };
            };
          };
        };
      }
    ).properties.scenarios.items.properties.steps.items.properties.expects.items.properties.values.items.properties.value;
    assert.deepEqual({ ...value, description: "" }, { type: ["string", "number", "boolean", "null", "array"], maxItems: 0, description: "" });
    assert.equal(typeof (await submitted(proposal, scenario({ steps: [step([1], 200, [{ path: "orders", value: [] }])] }))), "string");
    assert.match(
      text(await submitted(proposal, scenario({ steps: [step([1], 200, [{ path: "tags", value: [] }])] }))),
      /expects \[\] at tags, and the body the last call of the step answered holds \["vip"\] there\./,
    );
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

  it("checks what a plan expects against the whole body of an answer, which the model was given cut", async () => {
    const reading = { method: "GET", path: "/customers/c7" };
    const expecting = scenario({ steps: [step([1], 200, [{ path: "status", value: "ACTIVE" }])] });
    // Without the whole body, the watch holds what the model was given.
    const cut = await called(reading);
    assert.equal(typeof cut.screens.actions("ledger")[0]!.answer!.body, "string");
    assert.deepEqual(codes(await submitted(cut.proposal, expecting)), ["API-ANSWER"]);
    const whole = await called();
    whole.screens.keep(1, ANSWERS["GET /customers/c7"]!.body);
    assert.equal(((await whole.call(reading)) as { truncated?: boolean }).truncated, true);
    assert.deepEqual(codes(await submitted(whole.proposal, expecting)), []);
  });

  it("refuses a step that cites no call, or a number no call of its API returned", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const told = await submitted(proposal, scenario({ steps: [step([], 200), step([7], 200)] }));
    // What the scenario calls cannot be judged without its calls; that it expects no value of a body can.
    assert.deepEqual(codes(told), ["API-CALLS", "API-CALLS", "API-RULE"]);
    assert.deepEqual(codes(await submitted(proposal, scenario({ steps: [step([7], 200, [{ path: "name", value: "Ada" }])] }))), ["API-CALLS"]);
    assert.match(
      (told as { error: string }).error,
      /step 1, "Read the customer", cites no call: .*step 2, "Read the customer", cites 7, which no call of ledger_call_api returned/s,
    );
  });

  it("refuses a step that cites a call of the API of another application, and says to plan it in a scenario of that application", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const told = await submitted(proposal, scenario({ application: "desk", steps: [step([1], 200)] }));
    assert.match(
      (told as { error: string }).error,
      /Refused \(API-CALLS\): scenario read-customer, step 1, "Read the customer", cites 1, calls of the API of ledger: a scenario of an API calls the API of its application alone, desk\. Plan the calls of ledger in a scenario of its own, whose application is ledger\./,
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

  it("refuses at once what a step expects wrongly and what its scenario gets wrong: its operation, its case, its rule", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    const wrong = scenario({ operation: { method: "POST", path: "/customers" }, case: "negative", rule: " ", steps: [step([1], 201)] });
    assert.deepEqual(codes(await submitted(proposal, wrong)), ["API-ANSWER", "API-OPERATION", "API-CASE", "API-RULE"]);
  });

  it("keeps the scenarios of a refused call it refuses nothing in, and takes next the one corrected alone", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" }, { method: "GET", path: "/customers/zz" });
    const unknown = (status: number) => scenario({ id: "unknown-customer", case: "negative", steps: [step([2], status)] });
    const refused = (await submitted(proposal, scenario(), unknown(400))) as { error: string };
    assert.deepEqual(refused.error.split("\n").slice(1), [
      "Nothing else was refused.",
      "The plan holds 1 scenario: read-customer.",
      "Next: correct what is refused, and call propose_plan with only the scenarios corrected or added: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.",
    ]);
    assert.match(text(await submitted(proposal, unknown(404))), /^The plan is not closed yet\. It holds 2 scenarios: read-customer, unknown-customer\./);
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

  it("keeps a negative scenario by its status alone, its error body holding nothing stable", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/zz" });
    const told = await submitted(proposal, scenario({ id: "unknown-customer", case: "negative", steps: [step([1], 404)] }));
    assert.equal(typeof told, "string", JSON.stringify(told));
  });

  it("refuses a value that changed when the call was made again, and keeps one that did not", async () => {
    const { proposal } = await called({ method: "GET", path: "/clock" });
    const clock = { operation: { method: "GET", path: "/clock" } };
    const changed = (await submitted(proposal, scenario({ ...clock, steps: [step([1], 200, [{ path: "now", value: "10:00:01" }])] }))) as { error: string };
    assert.match(
      changed.error,
      /\(API-VOLATILE\): scenario read-customer, step 1, "Read the customer", expect 1, expects "10:00:01" at now, and that value changed when the tool made the call again at once \("changing": now\)/,
    );
    // A value that holds one that changed, or lies within a list whose length changed, changes too; so does any value of a body that changed whole.
    for (const path of ["last", "log.0"])
      assert.deepEqual(codes(await submitted(proposal, scenario({ ...clock, steps: [step([1], 200, [{ path, value: "x" }])] }))), ["API-VOLATILE"], path);
    const kept = await submitted(proposal, scenario({ ...clock, steps: [step([1], 200, [{ path: "zone", value: "UTC" }])] }));
    assert.equal(typeof kept, "string", JSON.stringify(kept));
    const ticked = await called({ method: "GET", path: "/tick" });
    const whole = (await submitted(
      ticked.proposal,
      scenario({ operation: { method: "GET", path: "/tick" }, steps: [step([1], 200, [{ path: "x", value: "y" }])] }),
    )) as {
      error: string;
    };
    assert.match(whole.error, /\(API-VOLATILE\): .*\("changing": the whole body\)/);
  });
});

describe("the data a scenario of an API writes", () => {
  /** The calls of a session that creates, changes and removes customers and orders, numbered from 1. */
  const CALLS = [
    { method: "GET", path: "/customers/c1" },
    { method: "POST", path: "/customers", body: { name: "Oqas Ada" } },
    { method: "PATCH", path: "/customers/{{2.customerId}}", body: { status: "ACTIVE" } },
    { method: "DELETE", path: "/customers/{{2.customerId}}" },
    { method: "POST", path: "/customers", body: { name: "Oqas Bob" } },
    { method: "PATCH", path: "/customers/c1", body: { status: "ACTIVE" } },
    { method: "DELETE", path: "/customers/c2" },
    { method: "PUT", path: "/orders/o1", body: { total: 1 } },
    { method: "DELETE", path: "/orders/{{8.orderId}}" },
    { method: "PUT", path: "/customers/{{5.customerId}}", body: { name: "Oqas Bob" } },
  ];
  const POST = { method: "POST", path: "/customers" };
  /** What the harness answers to one scenario that writes, alone in a proposal after the calls. */
  const told = async (steps: SubmittedStep[], changes: Partial<SubmittedScenario> = {}) =>
    submitted((await called(...CALLS)).proposal, scenario({ effect: "write", operation: POST, steps, ...changes }));
  const created = step([2], 201, [{ path: "status", value: "NEW" }]);
  const again = step([5], 201, [{ path: "status", value: "NEW" }]);

  it("refuses a call that writes in a scenario said to read, and a scenario said to write that cites none", async () => {
    assert.deepEqual(codes(await told([created], { effect: "read" })), ["API-EFFECT"]);
    assert.match(((await told([created], { effect: "read" })) as { error: string }).error, /cites the call 2, a POST, which creates/);
    assert.deepEqual(codes(await told([step([1], 200, [{ path: "name", value: "Ada" }])], { operation: { method: "GET", path: "/customers/{id}" } })), [
      "API-EFFECT",
    ]);
  });

  it("refuses a scenario that reads by its identifier a record a call created while the agent explored", async () => {
    const { proposal } = await called({ method: "POST", path: "/customers", body: { name: "Oqas Ada" } }, { method: "PATCH", path: "/customers/c2" });
    const read = scenario({ operation: { method: "PATCH", path: "/customers/{id}" }, steps: [step([2], 200, [{ path: "status", value: "ACTIVE" }])] });
    // The change of a record the scenario did not create is refused as such, and once.
    assert.doesNotMatch(text(await submitted(proposal, { ...read, effect: "write" })), /PLAN-RUN-DATA/);
    const { proposal: other } = await called({ method: "POST", path: "/customers", body: { name: "Oqas Ada" } }, { method: "PUT", path: "/customers/c2" });
    const put = scenario({
      effect: "write",
      operation: { method: "PUT", path: "/customers/{id}" },
      steps: [step([2], 200, [{ path: "status", value: "NEW" }])],
    });
    assert.match(
      text(await submitted(other, put)),
      /Refused \(PLAN-RUN-DATA\): scenario read-customer cites the call 2 \(PUT \/customers\/c2\), that names customers\/c2, a record the call 1 created while you explored: .* such as customers\/\{\{1\.customerId\}\}; or rely on a record the application held before the run\./,
    );
  });

  it("takes a call the API refused for one that writes nothing", async () => {
    const { proposal } = await called({ method: "PATCH", path: "/customers/zz", body: { status: "ACTIVE" } });
    const refusal = step([1], 404, [{ path: "message", value: "No customer zz" }]);
    const read = await submitted(
      proposal,
      scenario({ effect: "read", case: "negative", operation: { method: "PATCH", path: "/customers/{id}" }, steps: [refusal] }),
    );
    assert.deepEqual(codes(read), []);
  });

  it("takes a sign-in with the password of a test account for a call that writes nothing", async () => {
    const { proposal } = await called(
      { method: "POST", path: "/auth", body: { email: "{{demo.username}}", password: "{{demo.password}}" } },
      { method: "GET", path: "/customers/c1" },
    );
    const signIn = step([1], 200, [{ path: "token", value: "t1" }]);
    const read = step([2], 200, [{ path: "name", value: "Ada" }]);
    const told = await submitted(proposal, scenario({ steps: [signIn, read] }));
    assert.equal(typeof told, "string", text(told));
    // The same call without the password of an account is one that writes.
    const { proposal: other } = await called(
      { method: "POST", path: "/auth", body: { email: "ada", password: "guess" } },
      { method: "GET", path: "/customers/c1" },
    );
    assert.deepEqual(codes(await submitted(other, scenario({ steps: [signIn, read] }))), ["API-EFFECT"]);
  });

  it("refuses a change of a record the scenario did not create, naming the call that would", async () => {
    const changed = await told([created, step([6], 200, [{ path: "status", value: "ACTIVE" }]), step([4], 204)]);
    assert.deepEqual(codes(changed), ["API-DATA"]);
    assert.match(
      (changed as { error: string }).error,
      /cites the call 6, a PATCH of \/customers\/c1, a record it did not create: .* such as \/customers\/\{\{2\.id\}\}\./,
    );
    const first = await told([step([6], 200, [{ path: "status", value: "ACTIVE" }])], { operation: { method: "PATCH", path: "/customers/{id}" } });
    assert.deepEqual(codes(first), ["API-DATA"]);
    assert.match((first as { error: string }).error, /\{\{3\.id\}\}/);
    // A record removed by its path written out is not named by the answer that created it: the scenario did not remove its own.
    assert.deepEqual(codes(await told([again, step([7], 204)])), ["API-DATA", "API-CLEANUP"]);
    // What a step expects wrongly is told with what the scenario does to the data.
    assert.deepEqual(codes(await told([step([5], 200, [{ path: "status", value: "NEW" }]), step([7], 204)])), ["API-ANSWER", "API-DATA", "API-CLEANUP"]);
  });

  it("refuses data a scenario creates and never removes, unless it says why it cannot; a PUT on its own record creates nothing more", async () => {
    const kept = await told([created]);
    assert.deepEqual(codes(kept), ["API-CLEANUP"]);
    assert.match((kept as { error: string }).error, /creates data with the call 2, and none of its calls removes it\. .* say why in leaves/);
    assert.equal(typeof (await told([created], { leaves: "The API offers no operation that removes a customer." })), "string");
    assert.deepEqual(codes(await told([created], { leaves: " " })), ["API-CLEANUP"]);
    assert.match(
      ((await told([again, step([10], 200, [{ path: "customerId", value: "c2" }])])) as { error: string }).error,
      /creates data with the call 5, and none/,
    );
  });

  it("keeps a scenario that creates, changes and removes its own records, by POST or by PUT", async () => {
    assert.equal(typeof (await told([created, step([3], 200, [{ path: "status", value: "ACTIVE" }]), step([4], 204)])), "string");
    const put = await told([step([8], 200, [{ path: "orderId", value: "o1" }]), step([9], 204)], { operation: { method: "PUT", path: "/orders/{orderId}" } });
    assert.equal(typeof put, "string", JSON.stringify(put));
  });
});

describe("what a plan of the APIs leaves uncovered", () => {
  it("keeps each case of an operation it names by its path, and sets aside, as the journal says, what names none", async () => {
    const { proposal, journal } = await called({ method: "GET", path: "/customers/c1" });
    const operation = { asked: "Read a customer that was removed", reason: "GET /customers/{customerId} offers no removed customer to read." };
    const visual = { asked: "Compare the screens of the customers visually", reason: "The screens need a visual pass." };
    await proposal.tool().execute({ scenarios: [scenario()], uncovered: [operation, visual] });
    await proposal.tool().execute({ scenarios: [] });
    assert.deepEqual(proposal.accepted?.uncovered, [operation]);
    assert.ok(
      journal
        .entries()
        .some(
          (entry) =>
            entry.message ===
            "Set aside from what the plan of the APIs leaves uncovered, as it names no operation: Compare the screens of the customers visually",
        ),
    );
  });
});

describe("a value of a body at a position in a list of records", () => {
  /** A scenario that lists the customers, and expects the name of the first. */
  const listing = (path = "0.name") =>
    scenario({
      id: "list-customers",
      operation: { method: "GET", path: "/customers" },
      rule: "The customers are listed with their names.",
      steps: [step([1], 200, [{ path, value: path === "0.name" ? "Ada" : "c9" }])],
    });

  it("is warned of once: confirmed as it is, it is kept, as the journal says", async () => {
    const { proposal, journal } = await called({ method: "GET", path: "/customers" });
    const warned = await submitted(proposal, listing());
    assert.ok(typeof warned === "string");
    assert.match(warned, /^Warning \(PLAN-STATE\): the plan is not accepted yet\./);
    assert.match(warned, /- scenario list-customers, expect 1\.1 expects "Ada" at 0\.name, a position in a list of records\./);
    assert.match(warned, /Are you sure the scenario needs them\?/);
    assert.match(text(await submitted(proposal, listing())), /^The plan is not closed yet\. It holds 1 scenario: list-customers\./);
    assert.ok(journal.entries().some((entry) => entry.message.startsWith("The agent confirmed that scenario list-customers, expect 1.1 expects")));
  });

  it("is not lost to a call with no scenario sent in answer to the warning, which closes the plan only when it comes again", async () => {
    const TOLD = [
      "The plan is not closed yet. The scenario of your last call, list-customers, is not kept yet: the harness asked you about it, and a call with no scenario answers nothing.",
      'Next: call propose_plan again with that scenario, corrected or as it was: that keeps it. To leave it out instead, call propose_plan with "scenarios": [] again: that closes the plan without it.',
    ].join("\n");
    const warned = async () => {
      const { proposal } = await called({ method: "GET", path: "/customers" }, { method: "GET", path: "/customers/c1" });
      await submitted(proposal, scenario({ steps: [step([2], 200, [{ path: "name", value: "Ada" }])] }));
      assert.match(
        text(await submitted(proposal, listing())),
        /\nNext: call propose_plan again with the scenarios of this call, corrected or as they are: none of them is kept yet\.$/,
      );
      assert.equal(await submitted(proposal), TOLD);
      return proposal;
    };
    const confirmed = await warned();
    assert.match(text(await submitted(confirmed, listing())), /^The plan is not closed yet\. It holds 2 scenarios: read-customer, list-customers\./);
    // The same call again says the agent leaves the scenario out: the plan is closed with those kept before.
    const left = await warned();
    assert.match(closing(await submitted(left)), /^The plan was accepted with 1 scenario: /);
    assert.deepEqual(
      left.accepted?.scenarios.map((kept) => kept.id),
      ["read-customer"],
    );
  });

  it("is not kept of a refused call before the agent was warned of it, and is asked about once nothing is refused", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers" }, { method: "GET", path: "/customers/c1" });
    const read = (status: number) => scenario({ steps: [step([2], status, [{ path: "name", value: "Ada" }])] });
    const refused = (await submitted(proposal, listing(), read(201))) as { error: string };
    assert.deepEqual(refused.error.split("\n").slice(1), [
      "Nothing else was refused.",
      "Not kept yet: list-customers. The harness has a question about it, which it asks once nothing is refused: send it again.",
      "Next: correct what is refused, and call propose_plan with only the scenarios corrected or added, and the one not kept yet: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.",
    ]);
    assert.match(text(await submitted(proposal, listing(), read(200))), /^Warning \(PLAN-STATE\): the plan is not accepted yet\./);
    // Once confirmed, it is kept though the call is refused for another scenario.
    assert.match(text(await submitted(proposal, listing(), read(200))), /^The plan is not closed yet\. It holds 2 scenarios: list-customers, read-customer\./);
    const kept = (await submitted(proposal, listing(), read(201))) as { error: string };
    assert.deepEqual(kept.error.split("\n").slice(-2), [
      "The plan holds 2 scenarios: list-customers, read-customer.",
      "Next: correct what is refused, and call propose_plan with only the scenarios corrected or added: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.",
    ]);
  });

  it("is not asked about when the body holds no record, or the path stops before the list", async () => {
    const { proposal } = await called({ method: "GET", path: "/customers/c1" });
    assert.match(text(await submitted(proposal, scenario({ steps: [step([1], 200, [{ path: "tags.0", value: "vip" }])] }))), /^The plan is not closed yet/);
  });

  it("is refused once the agent confirmed it, when the reviewer of the plan judges the scenario does not need it", async () => {
    const asked: string[][] = [];
    const judge: StateJudge = {
      judge: async (items) => {
        asked.push(items.map((item) => item.key));
        return items.map((item) => ({ key: item.key, needed: false, reason: "The rule is that the customers are listed, not their order." }));
      },
    };
    const { proposal, journal } = await judgedBy(judge, { method: "GET", path: "/customers" });
    await submitted(proposal, listing());
    const refused = await submitted(proposal, listing());
    assert.ok(typeof refused !== "string");
    assert.match(
      refused.error,
      /^Refused \(PLAN-STATE\): scenario list-customers, expect 1\.1 expects "Ada" at 0\.name, a position in a list of records, and the reviewer of the plan judged the scenario does not need it: The rule is that the customers are listed, not their order\. Expect what identifies a record/,
    );
    // A result is judged once: the same plan is refused again without a new review, with what the gates refuse beside it.
    const again = (await submitted(proposal, listing(), scenario({ steps: [step([7], 200, [{ path: "name", value: "Ada" }])] }))) as { error: string };
    assert.deepEqual(
      [...again.error.matchAll(/^Refused \(([A-Z-]+)\)/gm)].map((match) => match[1]),
      ["API-CALLS", "PLAN-STATE"],
    );
    assert.deepEqual(asked, [["list-customers#value#0.name"]]);
    assert.ok(journal.entries().some((entry) => entry.message.includes("is not needed: The rule is that the customers")));
  });

  it("is kept when the reviewer of the plan judges the scenario needs it, or cannot judge", async () => {
    const needed: StateJudge = { judge: async (items) => items.map((item) => ({ key: item.key, needed: true, reason: "The rule is the order." })) };
    const first = await judgedBy(needed, { method: "GET", path: "/customers" });
    await submitted(first.proposal, listing());
    assert.match(text(await submitted(first.proposal, listing())), /^The plan is not closed yet/);
    assert.ok(first.journal.entries().some((entry) => entry.message.endsWith("is needed: The rule is the order.")));
    const failing: StateJudge = {
      judge: async () => {
        throw new Error("the review reached its turns limit.");
      },
    };
    const second = await judgedBy(failing, { method: "GET", path: "/customers" });
    await submitted(second.proposal, listing());
    assert.match(text(await submitted(second.proposal, listing())), /^The plan is not closed yet/);
    assert.ok(
      second.journal.entries().some((entry) => entry.level === "error" && entry.message.endsWith("they are kept: the review reached its turns limit.")),
    );
  });
});
