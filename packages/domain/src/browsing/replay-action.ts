import { BrowsingRefusedError } from "./browsing-errors.ts";
import { tabVariable } from "../test-repository/tab-variable.ts";
import { locatorElement, PATTERN, QUOTED, textOf, type LocatedElement } from "./locator-element.ts";
import type { PressedKey, RecordedStep } from "./shared-browser.ts";
import type { Shown } from "./step-code.ts";

/**
 * What a browser does to replay a step of a recording: open an address, act on an element by its locator, type or
 * press where the page has its focus, check what an element shows, or move in its history. A value kept secret is read
 * from the variable that holds it.
 */
export type ReplayAction =
  | { readonly kind: "goto"; readonly url: string }
  | { readonly kind: "click"; readonly element: LocatedElement }
  | { readonly kind: "select"; readonly element: LocatedElement; readonly value: string }
  | { readonly kind: "fill"; readonly element: LocatedElement; readonly value: Given }
  | { readonly kind: "type"; readonly text: Given }
  | { readonly kind: "press"; readonly key: PressedKey }
  | { readonly kind: "expect"; readonly element: LocatedElement; readonly shows?: Shows; readonly not?: boolean }
  | { readonly kind: "back" | "forward" | "reload" };

/**
 * What an element is expected to show: the value of a field, its text whole, a text it holds — each a text or a
 * pattern, a text matched in its case or not —, or how many elements its locator finds; it is only expected visible
 * otherwise — or hidden, when it is expected not to be.
 */
export type Shows = NonNullable<Shown>;

/**
 * The check of the line of a step that expects what an element shows, after its locator: whether it is expected not to,
 * the check, what it expects — a text, a pattern or a number — and whether the case of a text is ignored.
 */
const CHECK = new RegExp(
  String.raw`^(not\.)?(toBeVisible|toBeHidden|toHaveValue|toHaveText|toContainText|toHaveCount)\((?:(${QUOTED})|${PATTERN}|(\d+))?(, \{ ignoreCase: true \})?\)`,
);

/** A value a step gives: as it was recorded, or read from the variable that holds it. */
export type Given = { readonly value: string } | { readonly variable: string };

/** The variable a credential typed is read from, in the line of the step. */
const CREDENTIAL = /process\.env\.([A-Z][A-Z0-9_]*)!/;

/**
 * What a browser does to replay a step of a recording.
 *
 * @param step - The step.
 * @returns What to do.
 * @throws {@link BrowsingRefusedError} saying what to do, for a step on an element no locator tells apart, and for a
 * password the recording does not keep.
 */
export function replayActionOf(step: RecordedStep): ReplayAction {
  switch (step.kind) {
    case "open":
    case "goto":
      return { kind: "goto", url: step.value! };
    case "click":
      return { kind: "click", element: elementOf(step) };
    case "select":
      return { kind: "select", element: elementOf(step), value: step.value! };
    case "fill":
      return { kind: "fill", element: elementOf(step), value: givenOf(step) };
    case "type":
      return { kind: "type", text: givenOf(step) };
    case "press":
      return { kind: "press", key: step.value as PressedKey };
    case "expect":
      return { kind: "expect", element: elementOf(step), ...showsOf(step) };
    default:
      return { kind: step.kind };
  }
}

/** The element a step acts on, read back from its locator, on the page or on the tab of another application. */
function elementOf(step: RecordedStep): LocatedElement {
  const tab = step.application === undefined ? "page" : tabVariable(step.application);
  const element = step.locator?.startsWith(`${tab}.`) ? locatorElement(`page${step.locator.slice(tab.length)}`) : undefined;
  if (element === undefined)
    throw new BrowsingRefusedError(`Step ${step.number} acts on an element no locator tells apart: cut it out of the recording, or record it again.`);
  return element;
}

/** The value a step gives: as recorded, or the variable of a secret or of a credential. */
function givenOf(step: RecordedStep): Given {
  if (step.value !== undefined) return { value: step.value };
  const variable = step.mark?.kind === "secret" ? step.mark.variable : CREDENTIAL.exec(step.code)?.[1];
  if (variable === undefined)
    throw new BrowsingRefusedError(`Step ${step.number} typed a password the recording does not keep: mark it a secret, read from a variable, then replay it.`);
  return { variable };
}

/** What a step that expects what an element shows checks, as its line says it after its locator. */
function showsOf(step: RecordedStep): { readonly shows?: Shows; readonly not?: boolean } {
  const [, not, check, text, pattern, flags, count, caseless] = CHECK.exec(step.code.slice(`await expect(${step.locator}).`.length)) ?? [];
  const wanted = () => textOf(text, [pattern, flags]);
  const ignoreCase = caseless === undefined ? {} : { ignoreCase: true as const };
  switch (check) {
    case "toBeHidden":
      return { not: true };
    case "toHaveValue":
      return { shows: { value: wanted() }, ...negated(not) };
    case "toHaveText":
      return { shows: { text: wanted(), ...ignoreCase }, ...negated(not) };
    case "toContainText":
      return { shows: { contains: wanted(), ...ignoreCase }, ...negated(not) };
    case "toHaveCount":
      return { shows: { count: Number(count) }, ...negated(not) };
    default:
      return {};
  }
}

/** Whether a check is expected not to hold, as its line says it. */
const negated = (not: string | undefined): { readonly not?: boolean } => (not === undefined ? {} : { not: true });
