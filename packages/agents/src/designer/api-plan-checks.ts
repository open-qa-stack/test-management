import { isDeepStrictEqual } from "node:util";
import type { ToolDefinition } from "@open-qa-stack/domain";
import { scopedToolName } from "@open-qa-stack/tools";
import type { Refusal } from "./refusal.ts";
import type { ScreenWatch, WatchedAction, WatchedAnswer } from "./screen-watch.ts";
import type { SubmittedPlan, SubmittedScenario } from "./plan-proposal.ts";

/** A JSON schema, as the tool that submits a plan gives it. */
type Schema = Record<string, unknown> & { properties?: Record<string, Schema>; items?: Schema; required?: string[] };

/** What a scenario of an API is, beside what every scenario is. */
const API_SCENARIO: Record<string, Schema> = {
  kind: { type: "string", enum: ["api"] },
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
    },
    required: ["method", "path"],
    additionalProperties: false,
    description: "The operation of the contract the scenario verifies.",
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
          value: { type: ["string", "number", "boolean", "null"], description: "The value there, as the body answered it." },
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
  scenario.required = [...scenario.required!, "operation", "rule"];
  delete step.properties!["restores"];
  step.properties!["actions"] = {
    ...step.properties!["actions"],
    description: 'The numbers of the calls of the API that did the step, in order, as the results of the tool that calls the API returned them in "action".',
  };
  step.properties!["expects"] = { ...step.properties!["expects"], items: API_EXPECT };
  return {
    ...tool,
    description:
      "Submits the test plan of the API, once you have read its contract and the knowledge of its domain and called each operation the plan verifies. Each scenario verifies one business rule of one operation: its nominal path, an alternative path it allows, or an error it answers. Each step cites the calls that did it and expects the status and the values of the body its last call answered, copied as it answered them. A scenario that writes creates its own data. The harness writes the code from the calls you cite; it refuses a status or a value no call answered.",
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

/** Whether a status says a call failed. */
const failed = (status: number): boolean => status >= 400;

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
      const status =
        expect.status === undefined || expect.status === last.status
          ? []
          : [
              {
                code: "API-ANSWER",
                message: `${at2} expects the status ${expect.status}, and the last call of the step answered ${last.status}. Expect what it answered, or make the call that answers what the rule says.`,
              },
            ];
      // The schema of the tool asks for the values of each expect and the rule of each scenario: the harness refused a plan without them.
      const values = expect.values!.flatMap(({ path, value }): Refusal[] => {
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
  if (refusals.length > 0) return refusals;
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
  const belied =
    negative === failed(last.status)
      ? []
      : [
          {
            code: "API-CASE",
            message: negative
              ? `scenario ${id} is negative, and its last call answered ${last.status}: a negative scenario ends on the error the API answers, a status of 400 or more, such as an input it refuses or a record it does not hold.`
              : `scenario ${id} is ${scenario.case}, and its last call answered ${last.status}, an error: give it the case negative, or end it on a call the API carries out.`,
          },
        ];
  const values = scenario.steps.some((step) => step.expects.some((expect) => expect.values!.length > 0));
  const said = scenario.rule!.trim() !== "";
  const rule =
    said && values
      ? []
      : [
          {
            code: "API-RULE",
            message: `scenario ${id} ${said ? "expects no value of a body" : "names no business rule"}: a test of an API verifies what the operation does for the business, not only that it answers. Say in rule what it keeps, such as "a quote request starts in the state REQUESTED", and expect the values of the bodies that show it.`,
          },
        ];
  return [...named, ...belied, ...rule];
}
