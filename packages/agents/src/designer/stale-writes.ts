import type { PlannedScenario } from "@open-qa-stack/domain";
import type { SpecAssertion, SpecOutline } from "@open-qa-stack/tools";
import { writtenValues } from "./assertion-line.ts";
import { checkable, observed } from "./observed.ts";
import { MADE_UP } from "./plan-proposal.ts";
import type { Refusal } from "./refusal.ts";

/** A template literal of a test: its text between the backticks. */
const TEMPLATE = /`((?:[^`\\]|\\.)*)`/g;
/** A name a test gives a value with `const` or `let`, with the template it holds. */
const NAMED_TEMPLATE = /\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*`((?:[^`\\]|\\.)*)`/g;
/** The interpolations of a template literal. */
const INTERPOLATION = /\$\{[^}]*\}/g;
/** An interpolation in a template literal. */
const INTERPOLATED = /\$\{[^}]*\}/;
/** A count the test computes, such as `toHaveCount(before + 1)`: a number written as such holds for any run. */
const COMPUTED_COUNT = /\.toHaveCount\((?!\s*\d+\s*\))/;
/** An assertion that at least one element is there, which an element a past run left satisfies. */
const SOME = /\.not\.toHaveCount\(\s*0\s*\)/;

/** A value a test makes unique to its run: a template literal with an interpolation, and the names that hold it. */
export interface UniqueValue {
  /** The template, as the test writes it. */
  readonly template: string;
  /** Its text without its interpolations. */
  readonly text: string;
  /** The names of the values that hold it. */
  readonly names: readonly string[];
}

/**
 * The values a test makes unique to its run: the template literals of its text that hold an interpolation, such as
 * `` `Hello ${Date.now()}` ``, with the names of those it gives a name to.
 *
 * @param content - The text of the test.
 * @returns Each template once.
 */
export function uniqueValues(content: string): UniqueValue[] {
  const named = [...content.matchAll(NAMED_TEMPLATE)];
  const templates = [...new Set([...content.matchAll(TEMPLATE)].map((match) => match[1]!))].filter((template) => INTERPOLATED.test(template));
  return templates.map((template) => ({
    template,
    text: template.replace(INTERPOLATION, " "),
    names: named.filter((match) => match[2] === template).map((match) => match[1]!),
  }));
}

/**
 * Whether an assertion holds a value of a scenario the test made unique to its run: it names the template that holds
 * it, or a name given to that template, where the plan expects the value as written.
 *
 * @param assertion - The assertion.
 * @param text - The text the plan expects.
 * @param scenario - The scenario.
 * @param unique - The values the test makes unique, as `uniqueValues` gives them.
 * @returns `true` when the text holds a made-up value the scenario writes and the assertion holds that value made unique.
 */
export function holdsUnique(assertion: SpecAssertion, text: string, scenario: PlannedScenario, unique: readonly UniqueValue[]): boolean {
  return madeUp(scenario)
    .filter((value) => observed(value, [text]))
    .some((value) => unique.filter((candidate) => observed(value, [candidate.text])).some((candidate) => namesUnique(assertion.code, candidate)));
}

/** The values a scenario that writes invents, long enough to be told in a text. */
function madeUp(scenario: PlannedScenario): string[] {
  return scenario.effect === "write"
    ? scenario.data
        .filter((entry) => entry.from === MADE_UP)
        .map((entry) => entry.value)
        .filter(checkable)
    : [];
}

/**
 * What the gates refuse in the test of a scenario that writes on a screen: a text the plan expects shown that holds a
 * value the test writes, which its step asserts neither through that value made unique to the run nor through a count
 * of its elements the test computed, such as one more than before. A past run left that value on the screen, in a
 * list or a history: an assertion that it is there holds whether this run wrote it or not.
 *
 * @param outline - The outline of the test.
 * @param content - Its text.
 * @param scenario - The scenario of the plan.
 * @returns Every reason; none for a scenario that only reads or tests an API.
 */
export function staleWriteErrors(outline: SpecOutline, content: string, scenario: PlannedScenario): Refusal[] {
  const written = writtenValues(scenario);
  if (scenario.kind === "api" || written.length === 0) return [];
  const unique = uniqueValues(content);
  const invented = madeUp(scenario);
  return scenario.steps.flatMap((step, at) => {
    const number = at + 1;
    const range = outline.steps.find((candidate) => candidate.title?.startsWith(`${number}. `));
    // A step the test lacks is refused by the gates of every test.
    if (range === undefined) return [];
    const asserted = outline.assertions.filter((assertion) => range.start <= assertion.start && assertion.start < range.end);
    const some = asserted
      .filter((assertion) => SOME.test(assertion.code) && !unique.some((value) => namesUnique(assertion.code, value)))
      .map((): Refusal => ({
        code: "TEST-STALE",
        message: `step ${number} asserts that at least one element is there with not.toHaveCount(0): an element a past run left holds it even when this run writes nothing. Count the elements before the step that writes, and expect one more after, such as const before = await locator.count(); then await expect(locator).toHaveCount(before + 1);, or find the element by a value the test made unique to the run.`,
      }))
      .slice(0, 1);
    const texts = [...new Set(step.expects.flatMap((expect) => expect.shows))].filter(
      (text) => checkable(text) && written.some((value) => observed(value, [text])),
    );
    const stale = texts
      .filter(
        (text) =>
          !asserted.some(
            (assertion) =>
              holdsUnique(assertion, text, scenario, unique) ||
              (COMPUTED_COUNT.test(assertion.code) && observed(text, [...assertion.subject, ...assertion.expected])),
          ),
      )
      .map((text): Refusal => {
        const value = invented.find((candidate) => observed(candidate, [text]));
        return {
          code: "TEST-STALE",
          message: `step ${number} expects "${text}", which holds a value the test writes: a past run left it on the screen, so an assertion that it is there holds even when this run writes nothing. ${
            value === undefined
              ? `Count its elements before the step that writes it, and expect one more after, such as const before = await locator.count(); then await expect(locator).toHaveCount(before + 1);.`
              : `Make "${value}" unique to the run, such as const value = \`${value} \${Date.now()}\`;, enter that value and expect it through its name. When the application refuses a changed value, count the elements before the step that writes it and expect one more after.`
          }`,
        };
      });
    return [...stale, ...some];
  });
}

/** Whether a line of a test names a value it made unique: its template, or a name given to it. */
function namesUnique(code: string, { template, names }: UniqueValue): boolean {
  return code.includes(template) || names.some((name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(code));
}
