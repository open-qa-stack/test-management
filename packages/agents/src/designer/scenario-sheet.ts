import { effectWords, scenarioTags } from "./scenario-tags.ts";
import { applicationVariable, tabVariable, type ApiKey, type Block, type PlannedScenario, type PlannedStep } from "@open-qa-stack/domain";
import { apiContextLine, apiContextVariable, onApiContext } from "./api-context.ts";
import { apiSkeleton, laterBodies, TO_COMPLETE } from "./api-skeleton.ts";
import { assertionsOf, unrepeated, writtenValues } from "./assertion-line.ts";
import { blockSheet } from "./block-sheet.ts";
import { JOURNEY_LEVELS } from "./journey-levels.ts";
import type { DesignCursor } from "./design-cursor.ts";
import { oneLine } from "./one-line.ts";
import { MADE_UP } from "./plan-proposal.ts";
import { relayAt, relayLines } from "./relay.ts";
import { onTab } from "./tab-variable.ts";
import { fixturesFor, PLAYWRIGHT_ALONE, type FixturesFile, type TestFixtures } from "./test-fixtures.ts";

/**
 * The skeleton of the test of a scenario: one test, one `test.step` per step of the plan, titled by its
 * number then its action, with the lines of code the plan gives for it, then, for each expect, an assertion
 * of each text it names: that the page shows it, or no longer does. An assertion an earlier expect of the step
 * already gave is written once.
 *
 * @remarks
 * It parses and keeps the charter as it is. A step the plan gives no code for, such as one of an application
 * without a user interface, holds what to do as a comment instead. Its assertions find each text on the
 * element the plan gives for it — a field holds a value typed in it — or anywhere on the page when the plan
 * gives none. A scenario of an API has the skeleton of its own, which calls the API and opens no browser.
 *
 * A step that prepares the data of the test through the API of an application, or puts them back, makes its calls with a
 * request context of that API, which the test opens first and disposes of last, and asserts that each succeeded.
 *
 * @param scenario - The scenario.
 * @param screenshots - Whether each step ends with a screenshot attached to the report, as the charter may ask.
 * @param fixtures - What the test is given: the module of its `test`, and the applications that module gives.
 * @param keys - The key the API of each application asks of every call, by the identifier of the application; none by default.
 * @returns The text of the file.
 */
export function skeleton(
  scenario: PlannedScenario,
  screenshots: boolean,
  fixtures: TestFixtures = PLAYWRIGHT_ALONE,
  keys: Readonly<Record<string, ApiKey>> = {},
): string {
  if (scenario.kind === "api") return apiSkeleton(scenario, fixtures);
  // Another application the test acts on is a fixture where the repository gives it, with its tab; or else the test opens that tab.
  const others = scenario.applications ?? [];
  const given = others.filter((application) => fixtures.applications.includes(application));
  const fromFixture = (line: string) =>
    given.reduce((text, application) => text.replaceAll(tabVariable(application), `${applicationVariable(application)}.page`), line);
  const written = writtenValues(scenario);
  const codes = scenario.steps.map(codeOf);
  const steps = scenario.steps.map((step, at) => {
    const number = at + 1;
    // The expects of a step done on another application are asserted on the tab of that application.
    const here = (line: string) => (step.application === undefined ? line : onTab(line, step.application));
    const doing = step.code.length === 0 ? [`${TO_COMPLETE}${oneLine(step.action)}. Copy the code lines the browser tools returned.`] : codes[at]!;
    // Arriving on another application, the step first polls until what was done on the one before reached it.
    const relay = relayAt(scenario, at);
    const relayed = relay === undefined ? [] : relayLines(relay, /\.goto\(/.test(doing.at(-1)!)).map(here);
    const asserted = unrepeated(step.expects.map((expect) => assertionsOf(expect, written)));
    const expects = step.expects.flatMap((expect, k) => [`// Expect ${number}.${k + 1}: ${oneLine(expect.result)}.`, ...asserted[k]!.map(here)]);
    // A visual step ends with the comparison of the whole page with its reference, its image then its accessibility tree. What
    // changes from one run to the next is for the agent that writes the test to find and mask, as its sheet tells it.
    const compared =
      step.screenshot === undefined
        ? []
        : [
            here(`await expect(page).toHaveScreenshot({ fullPage: true, animations: "disabled", maxDiffPixelRatio: ${step.screenshot.tolerance} });`),
            here(`await expect(page.locator("body")).toMatchAriaSnapshot();`),
          ];
    const attach = screenshots
      ? [here(`await testInfo.attach(${JSON.stringify(String(number))}, { body: await page.screenshot(), contentType: "image/png" });`)]
      : [];
    // A body a call answered that a later step reads, such as the identifier of the record the test created, leaves its step.
    const kept = laterBodies(codes, at);
    const returned = kept.length === 0 ? [] : [`return { ${kept.join(", ")} };`];
    return [
      `  ${kept.length === 0 ? "" : `const { ${kept.join(", ")} } = `}await test.step(${JSON.stringify(`${number}. ${oneLine(step.action)}`)}, async () => {`,
      ...[...doing, ...relayed, ...expects, ...compared, ...attach, ...returned].map((line) => `    ${fromFixture(line)}`),
      "  });",
    ].join("\n");
  });
  // The steps from the one that restores on run whatever the steps before did: a test that fails leaves the data as it found it.
  const restoring = scenario.steps.findIndex((step) => step.restores === true);
  const opening = restoring === -1 ? 0 : prepared(codes, restoring);
  const deeper = (step: string) => step.replaceAll(/^/gm, "  ");
  const restored =
    restoring === -1
      ? steps
      : [
          ...steps.slice(0, opening),
          ...(opening === restoring
            ? steps.slice(restoring)
            : ["  try {", ...steps.slice(opening, restoring).map(deeper), "  } finally {", ...steps.slice(restoring).map(deeper), "  }"]),
        ];
  // The request context of each API the test calls is disposed of whatever its steps did.
  const called = calledApplications(scenario);
  const body =
    called.length === 0
      ? restored
      : [
          ...called.map((application) => `  ${apiContextLine(application, keys[application])}`),
          "  try {",
          ...restored.map(deeper),
          "  } finally {",
          ...called.map((application) => `    await ${apiContextVariable(application)}.dispose();`),
          "  }",
        ];
  const opened = others.filter((application) => !given.includes(application)).map(tabVariable);
  // The test asks for what its lines name: its page, or its own application for the page objects, and each other application.
  const names = (name: string) => steps.some((step) => new RegExp(`(?<![\\w.$])${name}\\.`).test(step));
  const own = applicationVariable(scenario.application);
  const asked = [
    ...(names("page") || !names(own) ? ["page"] : []),
    ...(names(own) ? [own] : []),
    ...given.map(applicationVariable),
    ...(opened.length === 0 ? [] : ["context"]),
    ...(called.length === 0 ? [] : ["playwright"]),
  ];
  const taken = `{ ${asked.join(", ")} }`;
  return [
    `import { expect, test } from ${JSON.stringify(fixtures.module)};`,
    "",
    `test(${JSON.stringify(oneLine(scenario.title))}, { tag: ${JSON.stringify(scenarioTags(scenario))} }, async (${screenshots ? `${taken}, testInfo` : taken}) => {`,
    ...opened.map((tab) => `  const ${tab} = await context.newPage();`),
    ...body,
    "});",
    "",
  ].join("\n");
}

/** The identifiers of the applications whose API a scenario calls, in the order it first calls each. */
function calledApplications(scenario: PlannedScenario): string[] {
  return [...new Set(scenario.steps.flatMap((step) => (step.lines ?? []).filter((line) => line.api === true).map((line) => line.application)))];
}

/**
 * How many steps of a test run before the `try` of the step that restores: those up to the last one whose answer that step,
 * or one after it, reads, as a preparation does. What failed there has nothing to put back.
 */
function prepared(codes: readonly (readonly string[])[], restoring: number): number {
  const read = codes.slice(restoring).join("\n");
  return codes.slice(0, restoring).findLastIndex((_, at) => laterBodies(codes, at).some((body) => new RegExp(`\\b${body}\\b`).test(read))) + 1;
}

/** The lines of code of a step: those of each call of an API sent with the request context of that API. */
function codeOf(step: PlannedStep): string[] {
  return step.code.flatMap((code, at) => {
    const line = step.lines?.[at];
    const lines = code.split("\n");
    return line?.api === true ? onApiContext(lines, line.application) : [code];
  });
}

/**
 * The values a scenario that writes invents, as JSON: each of its runs enters them again, so its test may have to make
 * one unique to the run. A scenario that only reads invents none.
 *
 * @param scenario - The scenario.
 * @returns The values, in the order of its data.
 */
export function inventedValues(scenario: PlannedScenario): string[] {
  return scenario.effect !== "write" ? [] : scenario.data.filter((entry) => entry.from === MADE_UP).map((entry) => JSON.stringify(entry.value));
}

/**
 * What a scenario that writes is told of the values it invents: the plan entered them once already when it explored,
 * and each run enters them again, so an application that keeps one unique refuses the very first run.
 */
function madeUpLine(scenario: PlannedScenario): string[] {
  const invented = inventedValues(scenario);
  if (invented.length === 0) return [];
  return [
    `Made up: ${invented.join(", ")}. The plan entered them already when it explored, and each run enters them again: one the application keeps unique, such as an email or a name, is refused as taken. Make such a value unique to the run, such as with a suffix of Date.now(), and use that same value wherever the test enters or expects it. So too for one a step expects back on a screen: a past run left it there, and only the value of this run proves it wrote.`,
  ];
}

/**
 * What a scenario that compares a screen is told of its comparison: where the skeleton holds it, and how the test masks
 * what changes from one run to the next. It is told beside the test, whose code holds no instruction.
 */
function comparedLine(scenario: PlannedScenario): string[] {
  if (scenario.steps.every((step) => step.screenshot === undefined)) return [];
  return [
    "Compared: a step that ends with toHaveScreenshot compares the whole screen with its reference, and the comparison stays at the end of that step. When the screen differs from one run to the next, add mask: [a locator of the zone that changes] to its options, as precise as can be; never raise the tolerance.",
  ];
}

/**
 * The sheet of the scenario open: what it is and what it is meant to verify — for a scenario of an API, the operation
 * and the business rule, and why it leaves its data when it does —, its data, how it masks what changes on a screen it compares, the elements of the
 * sources it cites, its file, the blocks it may import and the skeleton of its test, then the line that names the next call — or, when the harness
 * already ran that skeleton, what its run gave, which ends with that line. A scenario that repairs a
 * test the repository has is given no skeleton: its test is that one, which the request gives.
 *
 * @param cursor - Where the design stands, with a scenario open.
 * @param screenshots - Whether each step ends with a screenshot attached to the report.
 * @param fixtures - The file of the fixtures the tests of the repository share, if any.
 * @param keys - The key the API of each application asks of every call, by the identifier of the application; none by default.
 * @param blocks - The blocks of the test repository, which the test may import; none by default.
 * @param ran - What the harness tells of the run it made of the skeleton, ending with the next call, when it made one.
 * @returns The text the agent is told.
 */
export function scenarioSheet(
  cursor: DesignCursor,
  screenshots: boolean,
  fixtures?: FixturesFile,
  keys: Readonly<Record<string, ApiKey>> = {},
  blocks: readonly Block[] = [],
  ran?: string,
): string {
  const scenario = cursor.scenario!;
  const data = scenario.data.length === 0 ? "none" : scenario.data.map((entry) => `${JSON.stringify(entry.value)} (${entry.from})`).join("; ");
  const others =
    scenario.applications === undefined ? "" : `; it also acts on ${scenario.applications.join(", ")}, each in a tab of its own, as the skeleton gives them`;
  const cited = scenario.sources.map(({ source, item }) => (item === undefined ? source : `${source}: ${oneLine(item)}`));
  return [
    `Scenario ${cursor.rank} of ${cursor.plan.scenarios.length}: ${scenario.id} — ${scenario.title} (${scenario.level} level, ${scenario.kind}, ${scenario.case}, ${effectWords(scenario.effect)}), application ${scenario.application}${others}.`,
    `Intent: ${oneLine(scenario.intent)}.`,
    ...(scenario.operation === undefined
      ? []
      : [`Operation: ${scenario.operation.method.toUpperCase()} ${scenario.operation.path}. Rule: ${oneLine(scenario.rule!)}.`]),
    ...(scenario.leaves === undefined ? [] : [`Leaves its data: ${oneLine(scenario.leaves)}.`]),
    `Data: ${data}.`,
    ...madeUpLine(scenario),
    ...comparedLine(scenario),
    `Cited: ${cited.join("; ")}.`,
    `File: ${cursor.path}`,
    ...blockSheet(cursor.path!, [scenario.application, ...(scenario.applications ?? [])], blocks, JOURNEY_LEVELS.has(scenario.level)),
    ...(cursor.repairing ? [] : ["", skeleton(scenario, screenshots, fixturesFor(cursor.path!, fixtures), keys)]),
    ran ?? cursor.next(),
  ].join("\n");
}
