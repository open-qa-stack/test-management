import type { HeldElement, LocatedElement, LocatorFilter, TextMatch } from "@open-qa-stack/domain";
import type { Locator, Page } from "playwright-core";

/** The part of the page an element is looked for in, such as the row of a table that holds it: by role, and a part of its accessible name. */
export interface TargetScope {
  readonly role: string;
  readonly name?: string;
  /** What narrows the parts found, as a step of a recording writes it; none for a target of a tool. */
  readonly filters?: readonly LocatorFilter[];
}

/**
 * How a browser tool designates an element: by the locators the test charter recommends, and nothing
 * else, so that what the agent explores is what a test can write; inside a part of the page when the
 * element repeats, such as a button on each row. `exact` is what the locators of a snapshot end with: a
 * model that copies it changes nothing, names being matched exactly either way. An element the page gives a role and no
 * name, such as a list that shows only its placeholder, is told from the others of its role by a text it holds. So is
 * an element whose name holds a character of an icon font, which no model copies: a target is written without those
 * characters (`iconFree`) before a tool looks for its element.
 */
export type Target = (
  | { readonly role: string; readonly name?: string; readonly hasText?: string }
  | { readonly label: string }
  | { readonly placeholder: string }
  | { readonly testId: string }
  | { readonly text: string }
) & { readonly within?: TargetScope; readonly exact?: true; readonly filters?: readonly LocatorFilter[] };

const text = { type: "string", minLength: 1 } as const;
const within = {
  type: "object",
  description:
    'The part of the page that holds the element, when the locator of the snapshot starts with one: for a locator that starts with page.getByRole("row", { name: "…" }), the role row and that name, copied from the snapshot. It holds the element, it is never the element itself: to click the button Show Details of a row, the target is the button and within is the row.',
  properties: { role: text, name: { type: "string" } },
  required: ["role"],
  additionalProperties: false,
} as const;

/** What a model copies from the locators of a snapshot, which all end with it: names, labels and texts are always matched exactly, so it changes nothing. */
const exact = { const: true, description: "Names, labels and texts are always matched exactly: may be left out." } as const;

/**
 * What tells an element without a name, or with a name no locator can write, from the others of its role, as the
 * locators of a snapshot write it: `.filter({ hasText: "…" })`.
 */
const hasText = {
  type: "string",
  minLength: 1,
  description:
    'A text the element holds, for an element the page gives no name, such as a list that shows its placeholder, or a name with an icon, a character no locator can write: for a locator page.getByRole("listbox").filter({ hasText: "Country" }), the role listbox and hasText "Country", copied from the snapshot.',
} as const;

/** JSON Schema of a `Target`, for the parameters of the tools. */
export const TARGET_SCHEMA = {
  description:
    "The element, as the page snapshot recommends: by role and accessible name, by role and a text it holds when it has no name or a name with an icon, by label, by placeholder for a field the page gives neither a name nor a label, by test id, or by text; with within, inside the target, for the part of the page that holds it, when the snapshot names one.",
  oneOf: [
    { type: "object", properties: { role: text, name: { type: "string" }, hasText, exact, within }, required: ["role"], additionalProperties: false },
    { type: "object", properties: { label: text, exact, within }, required: ["label"], additionalProperties: false },
    { type: "object", properties: { placeholder: text, exact, within }, required: ["placeholder"], additionalProperties: false },
    { type: "object", properties: { testId: text, within }, required: ["testId"], additionalProperties: false },
    { type: "object", properties: { text, exact, within }, required: ["text"], additionalProperties: false },
  ],
} as const;

type AriaRole = Parameters<Page["getByRole"]>[0];

/**
 * How the accessible name of a target found by role is matched: exactly, for an element to act on, or as a
 * part of its name, for a part of the page, such as a row whose name is the text of all its cells.
 */
export type NameMatch = "exact" | "part";

/**
 * Builds the Playwright locator of a target, matching names, labels and texts exactly, and the name of the
 * part that holds it as a part of its name.
 *
 * @param page - The page to search.
 * @param target - The element, by role and name, label, test id, text or CSS selector, inside a part of the page or not.
 * @param match - How the name of a target found by role is matched; exactly by default.
 * @returns A locator for it.
 */
export function locate(page: Page, target: Target | LocatedElement, match: NameMatch = "exact"): Locator {
  const scope = target.within;
  const base: Page | Locator =
    scope === undefined ? page : narrowed(page, page.getByRole(scope.role as AriaRole, scope.name === undefined ? {} : { name: scope.name }), scope.filters);
  return narrowed(page, found(base, target, match), target.filters);
}

/** What a part of a locator finds, from the page or from the part that holds it. */
function found(base: Page | Locator, target: Target | HeldElement, match: NameMatch): Locator {
  if ("role" in target) {
    const byRole = base.getByRole(
      target.role as AriaRole,
      target.name === undefined ? {} : { name: target.name, ...(match === "exact" ? { exact: true } : {}) },
    );
    return "hasText" in target && target.hasText !== undefined ? byRole.filter({ hasText: target.hasText }) : byRole;
  }
  if ("label" in target) return base.getByLabel(target.label, { exact: true });
  if ("placeholder" in target) return base.getByPlaceholder(target.placeholder, { exact: true });
  if ("testId" in target) return base.getByTestId(target.testId);
  if ("css" in target) return base.locator(target.css);
  return base.getByText(target.text, { exact: true });
}

/** A text to match, or a pattern. */
const matched = (text: TextMatch): string | RegExp => (typeof text === "string" ? text : new RegExp(text.pattern, text.flags));

/**
 * What a locator finds, narrowed by each filter in turn: to the first, the last or the nth, to those that hold a text or
 * a pattern or not, to those that hold an element of the page or not, or to those visible or not.
 */
function narrowed(page: Page, locator: Locator, filters: readonly LocatorFilter[] = []): Locator {
  const held = (element: HeldElement) => narrowed(page, found(page, element, "exact"), element.filters);
  return filters.reduce((kept, filter) => {
    if ("first" in filter) return kept.first();
    if ("last" in filter) return kept.last();
    if ("nth" in filter) return kept.nth(filter.nth);
    if ("hasText" in filter) return kept.filter({ hasText: matched(filter.hasText) });
    if ("hasNotText" in filter) return kept.filter({ hasNotText: matched(filter.hasNotText) });
    if ("has" in filter) return kept.filter({ has: held(filter.has) });
    if ("hasNot" in filter) return kept.filter({ hasNot: held(filter.hasNot) });
    return kept.filter({ visible: filter.visible });
  }, locator);
}

/**
 * Writes the Playwright code of a target, for the agent to reuse in a test.
 *
 * @param target - The element.
 * @param match - How the name of a target found by role is matched; exactly by default.
 * @returns The code that locates it, as a test would write it.
 */
export function targetCode(target: Target, match: NameMatch = "exact"): string {
  const quote = (value: string) => JSON.stringify(value);
  const scope = target.within;
  const base =
    scope === undefined
      ? "page"
      : scope.name === undefined
        ? `page.getByRole(${quote(scope.role)})`
        : `page.getByRole(${quote(scope.role)}, { name: ${quote(scope.name)} })`;
  if ("role" in target) {
    const byRole =
      target.name === undefined
        ? `${base}.getByRole(${quote(target.role)})`
        : `${base}.getByRole(${quote(target.role)}, { name: ${quote(target.name)}${match === "exact" ? ", exact: true" : ""} })`;
    return target.hasText === undefined ? byRole : `${byRole}.filter({ hasText: ${quote(target.hasText)} })`;
  }
  if ("label" in target) return `${base}.getByLabel(${quote(target.label)}, { exact: true })`;
  if ("placeholder" in target) return `${base}.getByPlaceholder(${quote(target.placeholder)}, { exact: true })`;
  if ("testId" in target) return `${base}.getByTestId(${quote(target.testId)})`;
  return `${base}.getByText(${quote(target.text)}, { exact: true })`;
}
