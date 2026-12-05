import type { BrowsedPage, PressedKey, RecordedStep } from "./shared-browser.ts";

/**
 * What a gesture did, as a step tells it: the page opened, the element acted on by its locator — none when no locator
 * tells it apart —, and what it was given.
 */
export type StepAction =
  | { readonly kind: "open" | "goto"; readonly url: string }
  | { readonly kind: "click"; readonly locator?: string }
  | { readonly kind: "select"; readonly locator?: string; readonly value: string }
  | { readonly kind: "credential"; readonly locator?: string; readonly variable: string }
  | { readonly kind: "fill"; readonly locator?: string; readonly value?: string }
  | { readonly kind: "type"; readonly text: string }
  | { readonly kind: "press"; readonly key: PressedKey }
  | { readonly kind: "expect"; readonly locator?: string; readonly shown: Shown; readonly not?: boolean }
  | { readonly kind: "back" | "forward" | "reload" };

/**
 * What an element shows, which a step expects: the value a field holds, its text whole, a text it holds, how many
 * elements the locator finds, or itself, when it holds no text.
 */
export type Shown = { readonly value: string } | { readonly text: string } | { readonly contains: string } | { readonly count: number } | undefined;

/** The longest text a step expects whole: a longer one is expected to be held at its start, unless the step expects it not shown. */
export const MAX_EXPECTED_TEXT = 200;

/** What a line written for an element no locator tells apart says, in place of the action. */
const NO_LOCATOR = "no locator tells the element apart: give it a label, a role and name, or a test id";

/**
 * The step of a recording a gesture makes, with the line of a Playwright test that does the same.
 *
 * @remarks
 * An address of the user interface is written as its path, which the base URL of the test completes. A credential is
 * read from the variable that holds it, and a password typed is kept by no step: the line says so. An element no
 * locator tells apart gives a comment rather than a line that would act on another.
 *
 * @param action - What the gesture did.
 * @param page - Where the page was once it was done.
 * @param at - When it was done, as an ISO 8601 date.
 * @param uiUrl - The address of the user interface of the application.
 * @returns The step, without its number.
 */
export function stepOf(action: StepAction, page: BrowsedPage, at: string, uiUrl: string): Omit<RecordedStep, "number"> {
  const step = { at, page };
  const quote = (text: string) => JSON.stringify(text);
  const on = (locator: string | undefined, call: string) =>
    locator === undefined ? { code: `// ${NO_LOCATOR}.` } : { locator, code: `await ${locator}.${call};` };
  switch (action.kind) {
    case "open":
    case "goto": {
      const address = testAddress(action.url, uiUrl);
      return { ...step, kind: action.kind, value: address, code: `await page.goto(${quote(address)});` };
    }
    case "click":
      return { ...step, kind: "click", ...on(action.locator, "click()") };
    case "select":
      return { ...step, kind: "select", value: action.value, ...on(action.locator, `selectOption(${quote(action.value)})`) };
    case "credential":
      return { ...step, kind: "fill", ...on(action.locator, `fill(process.env.${action.variable}!)`) };
    case "fill":
      if (action.value === undefined)
        return {
          ...step,
          kind: "fill",
          ...(action.locator === undefined ? {} : { locator: action.locator }),
          code: "// A password was typed: the recording keeps none, a test reads it from a variable.",
        };
      return { ...step, kind: "fill", value: action.value, ...on(action.locator, `fill(${quote(action.value)})`) };
    case "type":
      return { ...step, kind: "type", value: action.text, code: `await page.keyboard.type(${quote(action.text)});` };
    case "press":
      return { ...step, kind: "press", value: action.key, code: `await page.keyboard.press(${quote(action.key)});` };
    case "expect":
      return { ...step, kind: "expect", ...expected(action.locator, action.shown, action.not === true) };
    case "back":
      return { ...step, kind: "back", code: "await page.goBack();" };
    case "forward":
      return { ...step, kind: "forward", code: "await page.goForward();" };
    case "reload":
      return { ...step, kind: "reload", code: "await page.reload();" };
  }
}

/**
 * The value and the line of a step that expects what an element shows, or that it does not: an element expected not
 * shown is expected hidden.
 */
function expected(locator: string | undefined, shown: Shown, not: boolean): Pick<RecordedStep, "locator" | "value" | "code"> {
  if (locator === undefined) return { code: `// ${NO_LOCATOR}.` };
  const quote = (text: string) => JSON.stringify(text);
  const expect = (call: string) => ({ locator, code: `await expect(${locator}).${not ? "not." : ""}${call};` });
  if (shown === undefined) return not ? { locator, code: `await expect(${locator}).toBeHidden();` } : expect("toBeVisible()");
  if ("value" in shown) return { value: shown.value, ...expect(`toHaveValue(${quote(shown.value)})`) };
  if ("count" in shown) return { value: String(shown.count), ...expect(`toHaveCount(${shown.count})`) };
  const whole = "text" in shown;
  const text = whole ? shown.text : shown.contains;
  // A text expected not shown is kept whole: not holding its start would say more than the test did.
  const kept = not ? text : text.slice(0, MAX_EXPECTED_TEXT);
  return { value: kept, ...expect(whole && kept === text ? `toHaveText(${quote(kept)})` : `toContainText(${quote(kept)})`) };
}

/** The address a test opens: its path for one of the user interface, which the base URL of the test completes; else itself. */
function testAddress(url: string, uiUrl: string): string {
  const address = new URL(url, uiUrl);
  return address.origin === new URL(uiUrl).origin ? `${address.pathname}${address.search}${address.hash}` : address.href;
}
