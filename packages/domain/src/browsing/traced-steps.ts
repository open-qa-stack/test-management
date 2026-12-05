import { baseUrlVariable } from "../config/base-url-variable.ts";
import { tabVariable } from "../test-repository/tab-variable.ts";
import { PRESSED_KEYS, type PressedKey, type RecordedStep } from "./shared-browser.ts";
import { stepOf, type StepAction } from "./step-code.ts";

/** A locator as the trace of a run names it, a part after the other: its kind, what it looks for, and how. */
export interface TracedLocator {
  /** `role`, `label`, `test-id`, `text`, or another kind no recording writes. */
  readonly kind: string;
  /** The role, the label, the test id or the text. */
  readonly body: string;
  readonly options: { readonly name?: string; readonly exact?: boolean };
  /** The part it is looked for in. */
  readonly next?: TracedLocator;
}

/** What a run did on a page, as its Playwright trace keeps it. */
export interface TracedAction {
  /** The method of Playwright the test called: `goto`, `click`, `fill`, `selectOption`, `press`, `expect`, `goBack`… */
  readonly method: string;
  /** What it was called with, as the trace keeps it. */
  readonly params: Readonly<Record<string, unknown>>;
  /** When it was done, as an ISO 8601 date. */
  readonly at: string;
  /** The page it was done on, by the identifier the trace gives it. */
  readonly page: string;
  /** Where that page was once it was done. */
  readonly url: string;
  /** The element it acts on; none for an action on the page itself. */
  readonly locator?: TracedLocator;
}

/** A page of a run as a recording keeps it: the application of its tab, the address of its user interface, and the credentials of its test accounts. */
export interface TracedTab {
  /** The application of the tab, when it is not that of the recording; none for the page of the recording. */
  readonly application?: string;
  /** The address of the user interface of its application, whose paths the steps write. */
  readonly uiUrl: string;
  /** The credentials of the test accounts of its application, each with the variable that holds it. */
  readonly credentials: ReadonlyMap<string, string>;
}

/** The words of a field whose value a recording keeps none of: a test reads it from a variable. */
const SECRET = /pass|secret|token|mot de passe/i;

/** A string as a recording writes it. */
const quote = (text: string) => JSON.stringify(text);

/** An element by its role, label, test id or text, as a recording writes it; none for another kind. */
function elementCode({ kind, body, options }: TracedLocator): string | undefined {
  switch (kind) {
    case "role":
      if (options.name === undefined) return `getByRole(${quote(body)})`;
      return `getByRole(${quote(body)}, { name: ${quote(options.name)}${options.exact === true ? ", exact: true" : ""} })`;
    case "label":
      return `getByLabel(${quote(body)}, { exact: true })`;
    case "test-id":
      return `getByTestId(${quote(body)})`;
    case "text":
      return `getByText(${quote(body)}, { exact: true })`;
    default:
      return undefined;
  }
}

/** The kinds of the parts of a traced locator that narrow what the part before finds. */
const FILTERS = new Set(["first", "last", "nth", "has-text"]);

/** A part that narrows what the part before finds, as a recording writes it; none for one it does not write. */
function filterCode({ kind, body, options }: TracedLocator): string | undefined {
  switch (kind) {
    case "first":
      return "first()";
    case "last":
      return "last()";
    case "nth":
      return /^\d+$/.test(body) ? `nth(${body})` : undefined;
    default:
      // A text held, whatever its case, as the filter of a locator matches one; a pattern, or a text matched in its case, is none.
      return typeof body === "string" && options.exact !== true ? `filter({ hasText: ${quote(body)} })` : undefined;
  }
}

/**
 * The locator of a recording that finds what a traced one does: an element by its role and name, label, test id or
 * text, inside a part of the page by its role and name when it is looked for in one, each narrowed to the first, the
 * last or the nth of those found, or to those that hold a text.
 *
 * @remarks
 * A recording finds a label or a text whole, as its replay does. Any other locator — a CSS selector, another filter, a
 * chain of more parts — gives none: the step says no locator tells its element apart.
 *
 * @param locator - The locator, as the trace names it.
 * @returns Its code, such as `page.getByRole("row").filter({ hasText: "Lyon" }).getByRole("button", { name: "Pay" })`;
 * none for a locator a recording does not write.
 */
export function tracedLocatorCode(locator: TracedLocator): string | undefined {
  const groups: { readonly part: TracedLocator; readonly filters: TracedLocator[] }[] = [];
  // The first part is never a filter: a trace starts with what it looks for.
  for (let part: TracedLocator | undefined = locator; part !== undefined; part = part.next)
    if (FILTERS.has(part.kind)) groups.at(-1)!.filters.push(part);
    else groups.push({ part, filters: [] });
  if (groups.length > 2 || (groups.length === 2 && locator.kind !== "role")) return undefined;
  // The part of the page an element is looked in is found by its role and name, its name held.
  const parts = groups.flatMap(({ part, filters }, at) => [
    elementCode(at === 0 && groups.length === 2 ? { ...part, options: part.options.name === undefined ? {} : { name: part.options.name } } : part),
    ...filters.map(filterCode),
  ]);
  return parts.includes(undefined) ? undefined : `page.${parts.join(".")}`;
}

/** The text an expectation of a trace gives, its first, and whether it is held or whole; none for a pattern, or a text matched whatever its case. */
function expectedText(params: TracedAction["params"]): { readonly text: string; readonly held: boolean } | undefined {
  const [first] = Array.isArray(params["expectedText"]) ? (params["expectedText"] as unknown[]) : [];
  const { string: text, matchSubstring, ignoreCase } = (first ?? {}) as { string?: unknown; matchSubstring?: unknown; ignoreCase?: unknown };
  return typeof text === "string" && ignoreCase !== true ? { text, held: matchSubstring === true } : undefined;
}

/** The option a traced choice gives, its first: by its value or label. */
function chosen(params: TracedAction["params"]): string | undefined {
  const [first] = Array.isArray(params["options"]) ? (params["options"] as unknown[]) : [];
  const option = first as { valueOrLabel?: unknown; value?: unknown; label?: unknown } | undefined;
  const value = option?.valueOrLabel ?? option?.value ?? option?.label;
  return typeof value === "string" ? value : undefined;
}

/** What a traced expectation expects, as a recording keeps it; none for one a recording does not write. */
function expectation(action: TracedAction, locator: string | undefined): StepAction | undefined {
  const { params } = action;
  const not = params["isNot"] === true;
  const on = locator === undefined ? {} : { locator };
  const expected = expectedText(params);
  const count = params["expectedNumber"];
  switch (params["expression"]) {
    case "to.be.visible":
      return { kind: "expect", ...on, shown: undefined, not };
    case "to.be.hidden":
      return { kind: "expect", ...on, shown: undefined, not: !not };
    case "to.have.text":
      return expected === undefined ? undefined : { kind: "expect", ...on, shown: expected.held ? { contains: expected.text } : { text: expected.text }, not };
    case "to.have.value":
      return expected === undefined ? undefined : { kind: "expect", ...on, shown: { value: expected.text }, not };
    case "to.have.count":
      return typeof count === "number" ? { kind: "expect", ...on, shown: { count }, not } : undefined;
    default:
      return undefined;
  }
}

/** What a traced action did, as a step of a recording tells it; none for an action a recording does not keep. */
function actionOf(action: TracedAction, opened: boolean, credentials: ReadonlyMap<string, string>): StepAction | undefined {
  const locator = action.locator === undefined ? undefined : tracedLocatorCode(action.locator);
  const on = locator === undefined ? {} : { locator };
  const { params } = action;
  switch (action.method) {
    case "goto":
      return { kind: opened ? "goto" : "open", url: action.url };
    case "click":
    case "dblclick":
      return { kind: "click", ...on };
    case "fill": {
      const value = params["value"];
      // A credential of a test account is typed from its variable, as on a browser.
      const variable = typeof value === "string" ? credentials.get(value) : undefined;
      if (variable !== undefined) return { kind: "credential", ...on, variable };
      // A secret typed by a test is kept by no recording: its value is left out, as a password typed on a browser is.
      const secret = typeof value !== "string" || SECRET.test(`${action.locator?.body ?? ""} ${action.locator?.options.name ?? ""}`);
      return { kind: "fill", ...on, ...(secret ? {} : { value }) };
    }
    case "selectOption": {
      const value = chosen(params);
      return value === undefined ? undefined : { kind: "select", ...on, value };
    }
    case "press": {
      const key = params["key"];
      return PRESSED_KEYS.includes(key as PressedKey) ? { kind: "press", key: key as PressedKey } : undefined;
    }
    case "expect":
      return expectation(action, locator);
    case "goBack":
      return { kind: "back" };
    case "goForward":
      return { kind: "forward" };
    case "reload":
      return { kind: "reload" };
    default:
      return undefined;
  }
}

/**
 * The steps of a recording that does what a run of a test did, as its Playwright trace keeps it.
 *
 * @remarks
 * Each page the run acted on is a tab, which says its application: the first is the page of the recording, and a page
 * of another application is the tab of that application, whose steps a test does on it, as a journey does — opened at
 * an address of its user interface, which the variable of its base URL completes. What the run did on a page no tab is
 * given for is left out. Of what it did, the steps keep the moves of the page, the clicks, the values given and chosen,
 * the keys pressed that a recording knows, and what it expected visible or hidden, to hold a text or a value, to
 * contain a text, or to find so many elements — or not to —; any other action is left out. The value of a field whose
 * label or name says a secret is kept by none: the step says a password was typed, which a test reads from a variable.
 * A value that is a credential of a test account of the application is typed from the variable that holds it, as a
 * credential typed on a browser.
 *
 * @param actions - What the run did, in order.
 * @param tabOf - The tab of a page, by its identifier and the address it was at when first acted on; none to leave it out.
 * @returns The steps, numbered from 1; none when the run did nothing a recording keeps.
 */
export function tracedSteps(actions: readonly TracedAction[], tabOf: (page: string, url: string) => TracedTab | undefined): RecordedStep[] {
  const tabs = new Map<string, TracedTab | undefined>();
  const opened = new Set<string>();
  const steps: RecordedStep[] = [];
  for (const action of actions) {
    if (!tabs.has(action.page)) tabs.set(action.page, tabOf(action.page, action.url));
    const tab = tabs.get(action.page);
    const done = tab === undefined ? undefined : actionOf(action, opened.has(action.page), tab.credentials);
    if (tab === undefined || done === undefined) continue;
    opened.add(action.page);
    const step = stepOf(done, { url: action.url, title: "" }, action.at, tab.uiUrl);
    steps.push({ number: steps.length + 1, ...(tab.application === undefined ? step : onTab(step, tab.application)) });
  }
  return steps;
}

/** A step done on the tab of another application: its locator and its line on that tab, and an address of its user interface opened from its base URL. */
function onTab(step: Omit<RecordedStep, "number">, application: string): Omit<RecordedStep, "number"> {
  const tab = tabVariable(application);
  const path = /^await page\.goto\(("\/.*")\);$/.exec(step.code)?.[1];
  const code =
    path === undefined
      ? step.code.replace(/(^await |expect\()page\./, `$1${tab}.`)
      : `await ${tab}.goto(new URL(${path}, process.env.${baseUrlVariable(application)}).href);`;
  return { ...step, ...(step.locator === undefined ? {} : { locator: step.locator.replace(/^page\./, `${tab}.`) }), code, application };
}
