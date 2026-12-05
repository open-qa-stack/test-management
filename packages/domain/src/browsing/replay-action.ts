import type { DesignatedElement } from "../config/types.ts";
import { BrowsingRefusedError } from "./browsing-errors.ts";
import { locatorElement } from "./locator-element.ts";
import type { PressedKey, RecordedStep } from "./shared-browser.ts";

/**
 * What a browser does to replay a step of a recording: open an address, act on an element by its locator, type or
 * press where the page has its focus, check what an element shows, or move in its history. A value kept secret is read
 * from the variable that holds it.
 */
export type ReplayAction =
  | { readonly kind: "goto"; readonly url: string }
  | { readonly kind: "click"; readonly element: DesignatedElement }
  | { readonly kind: "select"; readonly element: DesignatedElement; readonly value: string }
  | { readonly kind: "fill"; readonly element: DesignatedElement; readonly value: Given }
  | { readonly kind: "type"; readonly text: Given }
  | { readonly kind: "press"; readonly key: PressedKey }
  | { readonly kind: "expect"; readonly element: DesignatedElement; readonly shows?: Shows }
  | { readonly kind: "back" | "forward" | "reload" };

/** What an element is expected to show: the value of a field, its text whole, or a text it holds; it is only expected visible otherwise. */
export type Shows = { readonly value: string } | { readonly text: string } | { readonly contains: string };

/** The check of the line of a step that expects what an element shows. */
const CHECK = /\.(toHaveValue|toHaveText|toContainText)\(/;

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

/** The element a step acts on, read back from its locator. */
function elementOf(step: RecordedStep): DesignatedElement {
  const element = step.locator === undefined ? undefined : locatorElement(step.locator);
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

/** What a step that expects what an element shows checks, as its line says it. */
function showsOf(step: RecordedStep): { readonly shows?: Shows } {
  const check = CHECK.exec(step.code)?.[1];
  const value = step.value!;
  if (check === undefined) return {};
  return { shows: check === "toHaveValue" ? { value } : check === "toHaveText" ? { text: value } : { contains: value } };
}
