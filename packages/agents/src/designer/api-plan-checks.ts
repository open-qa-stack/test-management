import { isDeepStrictEqual } from "node:util";
import type { ToolDefinition } from "@open-qa-stack/domain";
import { scopedToolName } from "@open-qa-stack/tools";
import type { Refusal } from "./refusal.ts";
import type { ScreenWatch, WatchedAction, WatchedAnswer } from "./screen-watch.ts";
import { RULE_IN_OPERATION } from "./given-plan.ts";
import type { SubmittedPlan, SubmittedScenario } from "./plan-proposal.ts";

/** A JSON schema, as the tool that submits a plan gives it. */
type Schema = Record<string, unknown> & { properties?: Record<string, Schema>; items?: Schema; required?: string[] };

/** What a scenario of an API is, beside what every scenario is. */
const API_SCENARIO: Record<string, Schema> = {
  kind: { type: "string", description: "Leave it out: every scenario of this plan has the kind api, which the harness writes." },
  case: {
    type: "string",
    enum: ["nominal", "alternative", "negative"],
    description:
      "nominal for the path the operation is for; alternative for another path it allows, such as an optional parameter, another state of the record or another role; negative for the error it answers to an input it refuses, a record it does not hold or a call it forbids.",
  },
  operation: {
    type: "object",
    properties: {
      method: { type: "string", minLength: 1 },
      path: { type: "string", minLength: 1, description: "The path of the operation in its contract, such as /customers/{customerId}." },
      rule: { type: "string", description: RULE_IN_OPERATION },
    },
    required: ["method", "path"],
    additionalProperties: false,
    description: "The operation of the contract the scenario verifies.",
  },
  leaves: {
    type: "string",
    minLength: 1,
    description:
      "For a scenario that writes and cannot remove what it creates — the API offers no operation that removes it, or forbids it —, why. Leave it out otherwise: the scenario ends on the call that removes what it created.",
  },
  rule: {
    type: "string",
    minLength: 1,
    description:
      "The business rule the scenario verifies, in one sentence: what the operation does for the business, such as: a quote request starts in the state REQUESTED.",
  },
};

/** What a step of a scenario of an API expects of the last call it cites. */
const API_EXPECT: Schema = {
  type: "object",
  properties: {
    result: { type: "string", minLength: 1, description: "One result the call answered, in one sentence." },
    status: { type: "integer", minimum: 100, maximum: 599, description: "The status the last call of the step answered." },
    values: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          path: { type: "string", minLength: 1, description: "Where the body holds it, from its root, such as customer.name or items.0.id." },
          value: {
            type: ["string", "number", "boolean", "null", "array"],
            maxItems: 0,
            description: "The value there, as the body answered it; [] for a list that holds nothing.",
          },
        },
        required: ["path", "value"],
        additionalProperties: false,
      },
      description: "Values of the body the last call of the step answered that show the rule.",
    },
  },
  required: ["result", "status", "values"],
  additionalProperties: false,
};

/**
 * The tool that submits the plan of a pass of the API: each scenario calls the API of its application, names the operation
 * it verifies and the business rule it keeps, and each step expects the status and the values its last call answered.
 *
 * @param tool - The tool that submits a plan of screens.
 * @returns The same tool, its scenarios those of an API.
 */
export function apiPlanTool(tool: ToolDefinition): ToolDefinition {
  const parameters = structuredClone(tool.parameters) as Schema;
  const scenario = parameters.properties!["scenarios"]!.items!;
  const step = scenario.properties!["steps"]!.items!;
  Object.assign(scenario.properties!, API_SCENARIO);
  // The harness knows the kind of each scenario, and takes the rule where the agent wrote it: the gates refuse a scenario without one.
  scenario.required = [...scenario.required!.filter((property) => property !== "kind"), "operation"];
  delete step.properties!["restores"];
  step.properties!["actions"] = {
    ...step.properties!["actions"],
    description: 'The numbers of the calls of the API that did the step, in order, as the results of the tool that calls the API returned them in "action".',
  };
  step.properties!["expects"] = { ...step.properties!["expects"], items: API_EXPECT };
  return {
    ...tool,
    description:
      "Submits the test plan of the API, once you have read its contract and the knowledge of its domain and called each operation the plan verifies. Each scenario verifies one business rule of one operation: its nominal path, an alternative path it allows, or an error it answers. Each step cites the calls that did it and expects the status and the values of the body its last call answered, copied as it answered them. A scenario that writes creates its own data. The harness writes the code from the calls you cite; it refuses a status or a value no call answered. A call the server failed on, with a status of 500 or more, is expected with the status the rule fixes and no value: its test fails on the application and shows the anomaly.",
    parameters,
  };
}

/**
 * A plan of an API, its expects given the texts of a screen they never hold, so that what reads them finds them empty.
 *
 * @param plan - The plan as the agent submitted it.
 * @returns The same plan.
 */
export function withoutScreen(plan: SubmittedPlan): SubmittedPlan {
  return {
    ...plan,
    scenarios: plan.scenarios.map((scenario) => ({
      ...scenario,
      steps: scenario.steps.map((step) => ({ ...step, expects: step.expects.map((expect) => ({ ...expect, shows: [], absent: [] })) })),
    })),
  };
}

/** A path of an operation of a contract: `/customers/{customerId}`, each parameter between braces. */
const PARAMETER = /\{[^/{}]+\}/g;

/**
 * The value a body holds at a path written with dots: `customer.name`, `items.0.id`.
 *
 * @param body - The body, as JSON parsed.
 * @param path - The path.
 * @returns Whether the body holds a value there, and that value.
 */
function heldAt(body: unknown, path: string): { readonly held: boolean; readonly value?: unknown } {
  let value = body;
  for (const part of path.split(".")) {
    if (typeof value !== "object" || value === null || !(part in value)) return { held: false };
    value = (value as Record<string, unknown>)[part];
  }
  return { held: true, value };
}

/**
 * Whether a call was made on an operation: its method, and its path read against the parameters of the operation, a
 * placeholder or a value standing for each.
 */
function onOperation(answer: WatchedAnswer, operation: { readonly method: string; readonly path: string }): boolean {
  const pattern = new RegExp(
    `^${operation.path
      .split(PARAMETER)
      .map((part) => part.replace(/[.*+?^$()|[\]\\]/g, "\\$&"))
      .join("[^/]+")}/?$`,
  );
  return answer.method.toUpperCase() === operation.method.toUpperCase() && pattern.test(answer.path.split("?")[0]!);
}

/** The methods of a call that create, change or remove data. */
const WRITING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Whether a call names, in its path, a value of the answer of one of the actions given: the record that action created. */
const namesRecordOf = (answer: WatchedAnswer, actions: readonly number[]): boolean => actions.some((action) => answer.path.includes(`{{${action}.`));

/**
 * What the gates refuse in what a scenario of an API does to the data: a call that writes in a scenario said to read, or
 * none in one said to write, a call the API refused or a sign-in writing nothing; a call that changes or removes a record the scenario did not create, which another test may
 * read; and a record it created that no call of the scenario removes, unless it says in leaves why it cannot.
 */
function dataRefusals(scenario: SubmittedScenario, calls: readonly WatchedAction[]): Refusal[] {
  const { id } = scenario;
  // A call the API refused wrote nothing, nor did a sign-in: a scenario of a refusal, or that signs in to read, only reads.
  const writing = calls.filter(({ answer }) => WRITING.has(answer!.method.toUpperCase()) && !failed(answer!.status) && !answer!.signsIn);
  if (scenario.effect === "read")
    return writing.length === 0
      ? []
      : [
          {
            code: "API-EFFECT",
            message: `scenario ${id} is said to only read, and it cites the call ${writing[0]!.number}, a ${writing[0]!.answer!.method.toUpperCase()}, which creates, changes or removes data. Give it the effect write.`,
          },
        ];
  if (writing.length === 0)
    return [
      {
        code: "API-EFFECT",
        message: `scenario ${id} is said to write, and none of the calls it cites writes. Give it the effect read, or cite the call that writes.`,
      },
    ];
  const created: number[] = [];
  const refusals: Refusal[] = [];
  let removed = false;
  for (const done of writing) {
    const answer = done.answer!;
    const method = answer.method.toUpperCase();
    const own = namesRecordOf(answer, created);
    // A record changed or removed is one the scenario created, named by a value of the answer of its call.
    if ((method === "PATCH" || method === "DELETE") && !own)
      refusals.push({
        code: "API-DATA",
        message: `scenario ${id} cites the call ${done.number}, a ${method} of ${answer.path}, a record it did not create: another test may read it. Create the record in the scenario first, then name it in the path by a value of the answer of that call, such as /customers/{{${created[0] ?? 3}.id}}.`,
      });
    if (method === "DELETE" && own && !failed(answer.status)) removed = true;
    if ((method === "POST" || (method === "PUT" && !own)) && !failed(answer.status)) created.push(done.number);
  }
  const kept = created.length > 0 && !removed && (scenario.leaves ?? "").trim() === "";
  return [
    ...refusals,
    ...(kept
      ? [
          {
            code: "API-CLEANUP",
            message: `scenario ${id} creates data with the call ${created.join(", ")}, and none of its calls removes it. End it on the call that removes what it created; or, when the API cannot remove it, say why in leaves: its test is then kept apart, as one that leaves data.`,
          },
        ]
      : []),
  ];
}

/** Whether a path of a body is that of a value that changed, lies within it, or holds it: the whole body for the empty path. */
function overlaps(path: string, changing: string): boolean {
  return changing === "" || path === changing || path.startsWith(`${changing}.`) || changing.startsWith(`${path}.`);
}

/** Whether a status says a call failed. */
const failed = (status: number): boolean => status >= 400;
/** Whether a status says the server failed on a call, which no rule of the business answers. */
const crashed = (status: number): boolean => status >= 500;

/**
 * What the gates refuse in a scenario of an API: a step that cites no call of the API of its application, or a number no
 * call returned; a status or a value it expects that the last call of its step did not answer; a case its statuses
 * belie; no call on the operation it names; and a scenario that checks only the shape of the answers, without the
 * business rule the operation keeps.
 *
 * @param scenario - The scenario, of the kind `api`.
 * @param watch - What the session did, its calls of an API among its actions.
 * @returns The refusals, each with what to do.
 */
export function apiRefusals(scenario: SubmittedScenario, watch: ScreenWatch): Refusal[] {
  const { id, application } = scenario;
  const tool = scopedToolName(application, "call_api");
  const calls: WatchedAction[] = [];
  const refusals = scenario.steps.flatMap((step, at): Refusal[] => {
    const where = `scenario ${id}, step ${at + 1}, ${JSON.stringify(step.action)},`;
    const cited = step.actions.map((number) => ({ number, done: watch.action(number) }));
    const wrong = cited.filter(({ done }) => done?.answer === undefined || done.application !== application);
    // Calls of the API of another application: the scenario cannot hold them, whatever call it makes again.
    if (wrong.length > 0 && wrong.every(({ done }) => done?.answer !== undefined)) {
      const elsewhere = [...new Set(wrong.map(({ done }) => done!.application))].join(", ");
      return [
        {
          code: "API-CALLS",
          message: `${where} cites ${wrong.map(({ number }) => number).join(", ")}, calls of the API of ${elsewhere}: a scenario of an API calls the API of its application alone, ${application}. Plan the calls of ${elsewhere} in a scenario of its own, whose application is ${elsewhere}.`,
        },
      ];
    }
    if (cited.length === 0 || wrong.length > 0)
      return [
        {
          code: "API-CALLS",
          message: `${where} ${
            cited.length === 0 ? "cites no call" : `cites ${wrong.map(({ number }) => number).join(", ")}, which no call of ${tool} returned`
          }: the harness writes the code of a step of an API from the calls that did it. Make the call with ${tool}, then give in actions the numbers its results return in "action".`,
        },
      ];
    const steps = cited.map(({ done }) => done!);
    calls.push(...steps);
    const last = steps.at(-1)!.answer!;
    return step.expects.flatMap((expect, k): Refusal[] => {
      const at2 = `${where} expect ${k + 1},`;
      if (expect.status !== undefined && crashed(expect.status))
        return [
          {
            code: "API-SERVER",
            message: `${at2} expects the status ${expect.status}, a failure of the server: a test never expects one, it would keep the failure as the rule. Expect the status the rule fixes for this call, such as 400 for an input it refuses or 409 for a state that forbids it, and no value of the body: its test then fails on the application, which is kept as an anomaly. Or leave the scenario out in uncovered.`,
          },
        ];
      // The server failed on the call: the step expects what the rule fixes, which its test holds against the application.
      if (crashed(last.status))
        return expect.values!.length === 0
          ? []
          : [
              {
                code: "API-ANSWER",
                message: `${at2} expects values of the body of a call the server failed on, with the status ${last.status}: such a body holds no rule. Expect the status the rule fixes alone.`,
              },
            ];
      const status =
        expect.status === undefined || expect.status === last.status
          ? []
          : [
              {
                code: "API-ANSWER",
                message: `${at2} expects the status ${expect.status}, and the last call of the step answered ${last.status}. Expect what it answered, or make the call that answers what the rule says.`,
              },
            ];
      // The schema of the tool asks for the values of each expect: the harness refused a plan without them.
      const values = expect.values!.flatMap(({ path, value }): Refusal[] => {
        // A value that changed when the call was made again is none a test can expect: a date, a time, a generated identifier.
        const changed = (last.changing ?? []).find((changing) => overlaps(path, changing));
        if (changed !== undefined)
          return [
            {
              code: "API-VOLATILE",
              message: `${at2} expects ${JSON.stringify(value)} at ${path}, and that value changed when the tool made the call again at once ("changing": ${changed === "" ? "the whole body" : changed}): a test that expects it fails at its next run. Expect a value the rule fixes; a negative scenario may keep its rule by its status alone.`,
            },
          ];
        const found = heldAt(last.body, path);
        if (found.held && isDeepStrictEqual(found.value, value)) return [];
        return [
          {
            code: "API-ANSWER",
            message: `${at2} expects ${JSON.stringify(value)} at ${path}, and the body the last call of the step answered holds ${found.held ? JSON.stringify(found.value) : "nothing"} there. Copy a value of the body as it answered it, with its path from the root, such as customer.name or items.0.id.`,
          },
        ];
      });
      return [...status, ...values];
    });
  });
  // A negative scenario keeps its rule by the error the API answers: its body may hold nothing stable, such as a date and a trace.
  const values = scenario.case === "negative" || scenario.steps.some((step) => step.expects.some((expect) => expect.values!.length > 0));
  const said = (scenario.rule ?? "").trim() !== "";
  const rule =
    said && values
      ? []
      : [
          {
            code: "API-RULE",
            message: `scenario ${id} ${said ? "expects no value of a body" : "names no business rule"}: a test of an API verifies what the operation does for the business, not only that it answers. Say in rule what it keeps, such as "a quote request starts in the state REQUESTED", and expect the values of the bodies that show it.`,
          },
        ];
  // A step whose calls are unknown leaves nothing to judge in what the scenario calls: its operation, its case and what it does to the data.
  if (refusals.some((refusal) => refusal.code === "API-CALLS")) return [...refusals, ...rule];
  const operation = scenario.operation!;
  const answers = calls.map((done) => done.answer!);
  const named = answers.some((answer) => onOperation(answer, operation))
    ? []
    : [
        {
          code: "API-OPERATION",
          message: `scenario ${id} verifies the operation ${operation.method.toUpperCase()} ${operation.path}, and none of the calls it cites was made on it. Cite the call of that operation, or name the operation the scenario calls.`,
        },
      ];
  const last = answers.at(-1)!;
  const negative = scenario.case === "negative";
  // A call the server failed on is judged by the status the scenario expects of it, which the rule fixes.
  const expected = scenario.steps.at(-1)!.expects.findLast((expect) => expect.status !== undefined)?.status;
  const ending = crashed(last.status) && expected !== undefined ? expected : last.status;
  const belied =
    negative === failed(ending)
      ? []
      : [
          {
            code: "API-CASE",
            message: negative
              ? `scenario ${id} is negative, and its last call answered ${ending}: a negative scenario ends on the error the API answers, a status of 400 or more, such as an input it refuses or a record it does not hold.`
              : `scenario ${id} is ${scenario.case}, and its last call answered ${ending}, an error: give it the case negative, or end it on a call the API carries out.`,
          },
        ];
  return [...refusals, ...named, ...belied, ...rule, ...dataRefusals(scenario, calls)];
}
