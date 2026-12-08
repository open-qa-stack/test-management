import type { PlannedScenario } from "@open-qa-stack/domain";
import type { SpecOutline } from "@open-qa-stack/tools";
import { apiAssertions, lastCall } from "./api-skeleton.ts";
import { unrepeated } from "./assertion-line.ts";
import { MADE_UP } from "./plan-proposal.ts";
import type { Refusal } from "./refusal.ts";
import { PROPOSE_TOOL } from "./test-proposals.ts";

/** The fixtures of a test that open a browser. */
const BROWSER_FIXTURES = ["page", "context", "browser"];
/** The fixtures a function of a test takes: `async ({ request, page }) =>`. */
const TAKEN = /async\s*\(\s*\{([^}]*)\}/g;
/** The matchers an assertion of a status or of a value may use: each holds only for that value. */
const EQUAL = "(?:toBe|toEqual|toStrictEqual)";
/** Those an assertion of a list may use: `toBe` holds for no list a body answers, which is never the one the test writes. */
const EQUAL_LIST = "(?:toEqual|toStrictEqual)";

/** A line of code without its spaces nor its last semicolon, to compare two forms of the same statement. */
const bare = (code: string): string => code.replace(/\s+/g, "").replace(/;$/, "");

/** The names the skeleton gives the response and the body of a call, `response3` and `body3`: a test may name them otherwise. */
const NAMED = /\b(?:response|body)\d+\b/g;

/** A value a test computes rather than writes: a name, such as `email`, or a template, such as `` `user-${Date.now()}` ``. */
const COMPUTED = "[A-Za-z_$`].*";

/**
 * A pattern of an assertion of the skeleton, `expect(subject).toBe(value);`, or `expect(subject).toEqual([]);` for a list, which holds whichever matcher of equality it
 * uses and whatever names the test gives the response and the body it reads, such as `customerResponse`.
 *
 * @param line - The assertion of the skeleton.
 * @param unique - The values, as JSON, the test may make unique to its run: a computed value holds in their place.
 */
function assertionPattern(line: string, unique: ReadonlySet<string>): RegExp {
  const [, subject, matcher, value] = /^expect\((.*)\)\.(toBe|toEqual)\((.*)\)$/.exec(bare(line))!;
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const named = escape(subject!).replace(NAMED, "[A-Za-z_$][\\w$]*");
  const expected = unique.has(value!) ? `(?:${escape(value!)}|${COMPUTED})` : escape(value!);
  return new RegExp(`^expect\\(${named}\\)\\.${matcher === "toBe" ? EQUAL : EQUAL_LIST}\\(${expected}\\)$`);
}

/**
 * The values a scenario that writes invents, as JSON: its sheet asks the test to make the one the application keeps
 * unique, such as an email, unique to the run, so its assertion may expect the value the test computed.
 */
function uniqueValues(scenario: PlannedScenario): ReadonlySet<string> {
  if (scenario.effect !== "write") return new Set();
  return new Set(scenario.data.filter((entry) => entry.from === MADE_UP).map((entry) => bare(JSON.stringify(entry.value))));
}

/**
 * What the gates refuse in a test of an API, beside what they refuse in any test: a test that takes a fixture of the
 * browser, and a status or a value an expect of the plan names that no assertion of its step holds.
 *
 * @param outline - The outline of the test.
 * @param content - Its text.
 * @param scenario - The scenario of the plan, of the kind `api`.
 * @returns Every reason; none when the test calls the API alone and asserts what the plan expects.
 */
export function apiTestErrors(outline: SpecOutline, content: string, scenario: PlannedScenario): Refusal[] {
  const taken = [...content.matchAll(TAKEN)].flatMap((match) => match[1]!.split(",").map((name) => name.trim().split(/[\s:=]/)[0]!));
  const browsing = BROWSER_FIXTURES.filter((fixture) => taken.includes(fixture));
  const browser: Refusal[] =
    browsing.length === 0
      ? []
      : [
          {
            code: "TEST-BROWSER",
            message: `the test takes ${browsing.join(", ")}: a test of an API calls it with the request fixture alone, and opens no browser. Take { request }, as the skeleton does.`,
          },
        ];
  const unique = uniqueValues(scenario);
  const answers = scenario.steps.flatMap((step, at): Refusal[] => {
    const number = at + 1;
    const call = lastCall(step);
    const range = outline.steps.find((candidate) => candidate.title?.startsWith(`${number}. `));
    // A step the test lacks, or that makes no call, is refused by the gates of every test.
    if (call === undefined || range === undefined) return [];
    const asserted = outline.assertions
      .filter((assertion) => range.start <= assertion.start && assertion.start < range.end)
      .map((assertion) => bare(assertion.code));
    const remedy = [
      `Step ${number} must hold all of these, after its calls:`,
      ...unrepeated(step.expects.map((expect) => apiAssertions(expect, call))).flat(),
    ].join("\n");
    return step.expects.flatMap((expect, k) =>
      apiAssertions(expect, call)
        .filter((line) => !asserted.some((code) => assertionPattern(line, unique).test(code)))
        .map((line) => ({
          code: "TEST-ANSWER",
          message: `step ${number} must assert ${line} expect ${number}.${k + 1} of the plan names it (${expect.result}). An expected status or value is never changed or dropped; when the API answers otherwise, keep the assertion and call ${PROPOSE_TOOL} with diagnosis.${unique.size === 0 ? "" : " A made-up value the test makes unique to its run is expected through the name that holds it."}`,
          remedy,
        })),
    );
  });
  return [...browser, ...answers];
}
