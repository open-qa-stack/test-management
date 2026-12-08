import type { PlannedExpect, PlannedScenario, PlannedStep } from "@open-qa-stack/domain";
import { answerExpression } from "@open-qa-stack/tools";
import { unrepeated } from "./assertion-line.ts";
import { oneLine } from "./one-line.ts";
import { scenarioTags } from "./scenario-tags.ts";
import { PLAYWRIGHT_ALONE, type TestFixtures } from "./test-fixtures.ts";

/** The line of the code of a call that names its response: `const response3 = …`, the number of the action of the call. */
const RESPONSE = /\bconst response(\d+) = /g;
/** The line of the code of a call that reads its JSON answer: `const body3 = …`. */
const BODY = /\bconst (body\d+) = /g;
/** A call that creates a record, and one that removes a record. */
const CREATING = /\brequest\.(post|put)\(/;
const REMOVING = /\brequest\.delete\(/;

/**
 * The bodies the calls of a step answered that a later step reads, such as the identifier of the record it created: the
 * step returns them, out of its `test.step`.
 *
 * @param codes - The lines of code of each step of the test.
 * @param at - The index of the step.
 * @returns The names of the bodies, such as `body3`.
 */
export function laterBodies(codes: readonly (readonly string[])[], at: number): string[] {
  const later = codes.slice(at + 1).join("\n");
  return [...codes[at]!.join("\n").matchAll(BODY)].map((match) => match[1]!).filter((body) => new RegExp(`\\b${body}\\b`).test(later));
}

/**
 * The number of the last call a step of an API makes, which its expects are asserted on.
 *
 * @param step - The step, with the code of its calls.
 * @returns The number of the action of its last call; `undefined` for a step without one.
 */
export function lastCall(step: PlannedStep): number | undefined {
  return [...step.code.join("\n").matchAll(RESPONSE)].map((match) => Number(match[1])).at(-1);
}

/**
 * The assertions of an expect of a step of an API: the status its last call answered, then each value of its body.
 *
 * @param expect - The expect.
 * @param call - The number of the last call of the step.
 * @returns The lines of code, such as `expect(response3.status()).toBe(201);` and `expect(body3.customer.name).toBe("Ada");`, or
 * `expect(body3.items).toEqual([]);` for a list that holds nothing.
 */
export function apiAssertions(expect: PlannedExpect, call: number): string[] {
  const path = (written: string) => written.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  return [
    // The schema of a plan of an API asks each expect for its status and its values: the harness refused a plan without them.
    `expect(response${call}.status()).toBe(${expect.status!});`,
    // A list is compared by what it holds: no two empty lists are the same one.
    ...expect.values!.map(
      ({ path: at, value }) => `expect(${answerExpression(call, path(at))}).${Array.isArray(value) ? "toEqual" : "toBe"}(${JSON.stringify(value)});`,
    ),
  ];
}

/**
 * How the line of a skeleton starts that leaves a step to the agent that writes the test: the plan gave no code for it. A
 * skeleton that holds one does nothing at that step until it is completed.
 */
export const TO_COMPLETE = "// Do: ";

/** The type of what a step of a test of an API attaches to the report, under its number: what it exchanged with the API, as JSON. */
const EXCHANGE_TYPE = "application/json";

/**
 * The line that attaches to the report what the last call of a step exchanged with the API: its method, its address, its
 * status and the body it answered, under the number of the step, for a person to read in place of a capture.
 *
 * @param code - The code of the calls of the step.
 * @param call - The number of its last call.
 * @param number - The number of the step.
 * @returns The line.
 */
export function exchangeLine(code: string, call: number, number: number): string {
  const method = new RegExp(`\\bconst response${call} = await request\\.(\\w+)\\(`).exec(code)![1]!.toUpperCase();
  const body = new RegExp(`\\bconst body${call} = `).test(code) ? `, body: body${call}` : "";
  return `await testInfo.attach(${JSON.stringify(String(number))}, { body: JSON.stringify({ method: ${JSON.stringify(method)}, url: response${call}.url(), status: response${call}.status()${body} }), contentType: ${JSON.stringify(EXCHANGE_TYPE)} });`;
}

/**
 * The skeleton of the test of a scenario of an API: one test given the `request` fixture alone, one `test.step` per step
 * of the plan with the code of its calls, what its last call exchanged attached to the report, then, for each expect, the
 * assertion of its status and of each of its values, one an earlier expect of the step already gave written once.
 *
 * @remarks
 * A step returns the bodies a later step reads, such as the identifier of the record it created. The steps from the one
 * that removes what the scenario created run in a `finally`, after the step that created it: a test that fails after
 * that step still removes its record.
 *
 * @param scenario - The scenario, of the kind `api`.
 * @param fixtures - What the test is given: the module of its `test`.
 * @returns The text of the file.
 */
export function apiSkeleton(scenario: PlannedScenario, fixtures: TestFixtures = PLAYWRIGHT_ALONE): string {
  const codes = scenario.steps.map((step) => step.code.flatMap((code) => code.split("\n")));
  const steps = scenario.steps.map((step, at) => {
    const number = at + 1;
    const call = lastCall(step);
    const doing = codes[at]!.length === 0 ? [`${TO_COMPLETE}${oneLine(step.action)}. Copy the code lines the tool that calls the API returned.`] : codes[at]!;
    // What the step exchanged is attached before its assertions: a step that fails still tells what the API answered.
    const attached = call === undefined ? [] : [exchangeLine(codes[at]!.join("\n"), call, number)];
    const asserted = unrepeated(step.expects.map((expect) => (call === undefined ? [] : apiAssertions(expect, call))));
    const expects = step.expects.flatMap((expect, k) => [`// Expect ${number}.${k + 1}: ${oneLine(expect.result)}.`, ...asserted[k]!]);
    // A body a later step reads leaves the step it was answered in.
    const kept = laterBodies(codes, at);
    const returned = kept.length === 0 ? [] : [`return { ${kept.join(", ")} };`];
    return [
      `  ${kept.length === 0 ? "" : `const { ${kept.join(", ")} } = `}await test.step(${JSON.stringify(`${number}. ${oneLine(step.action)}`)}, async () => {`,
      ...[...doing, ...attached, ...expects, ...returned].map((line) => `    ${line}`),
      "  });",
    ].join("\n");
  });
  // What the scenario created is removed even when a step after the one that created it failed.
  const created = codes.findIndex((lines) => CREATING.test(lines.join("\n")));
  const removing = codes.findIndex((lines, at) => at > created && REMOVING.test(lines.join("\n")));
  const deeper = (step: string) => step.replaceAll(/^/gm, "  ");
  const guarded = created !== -1 && removing > created + 1;
  const body = guarded
    ? [
        ...steps.slice(0, created + 1),
        "  try {",
        ...steps.slice(created + 1, removing).map(deeper),
        "  } finally {",
        ...steps.slice(removing).map(deeper),
        "  }",
      ]
    : steps;
  return [
    `import { expect, test } from ${JSON.stringify(fixtures.module)};`,
    "",
    `test(${JSON.stringify(oneLine(scenario.title))}, { tag: ${JSON.stringify(scenarioTags(scenario))} }, async ({ request }, testInfo) => {`,
    ...body,
    "});",
    "",
  ].join("\n");
}
