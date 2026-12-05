import type { DesignatedElement } from "../config/types.ts";

/** A string as JSON writes it. */
const QUOTED = String.raw`"(?:[^"\\]|\\.)*"`;

/** What narrows what a part of a locator finds: the first, the last or the nth of them, or those that hold a text. */
const FILTER = String.raw`\.(?:first\(\)|last\(\)|nth\(\d+\)|filter\(\{ hasText: ${QUOTED} \}\))`;

/** The part of the page a locator starts in: `page`, or a role and a name inside it, narrowed or not. */
const SCOPE = String.raw`page(?:\.getByRole\((${QUOTED})(?:, \{ name: (${QUOTED}) \})?\)((?:${FILTER})*))?`;

/** The element itself: by role and name, label, test id or text. */
const ELEMENT = [
  String.raw`getByRole\((${QUOTED})(?:, \{ name: (${QUOTED})(?:, exact: true)? \})?\)`,
  String.raw`getByLabel\((${QUOTED}), \{ exact: true \}\)`,
  String.raw`getByTestId\((${QUOTED})\)`,
  String.raw`getByText\((${QUOTED}), \{ exact: true \}\)`,
].join("|");

const LOCATOR = new RegExp(`^${SCOPE}\\.(?:${ELEMENT})((?:${FILTER})*)$`);

/** Each filter of a part, read back. */
const FILTERS = new RegExp(String.raw`\.(?:(first)\(\)|(last)\(\)|nth\((\d+)\)|filter\(\{ hasText: (${QUOTED}) \}\))`, "g");

/** What narrows what a part of a locator finds: the first or the last of them, the nth from 0, or those that hold a text, whatever its case. */
export type LocatorFilter = { readonly first: true } | { readonly last: true } | { readonly nth: number } | { readonly hasText: string };

/** An element as a locator of a recording finds it: a designated element, it and the part it is looked in narrowed or not. */
export type LocatedElement = DesignatedElement & {
  readonly filters?: readonly LocatorFilter[];
  readonly within?: { readonly role: string; readonly name?: string; readonly filters?: readonly LocatorFilter[] };
};

/** The filters a part of a locator ends with, in order; none when it ends with none. */
function filtersOf(code: string): { readonly filters?: readonly LocatorFilter[] } {
  const filters = [...code.matchAll(FILTERS)].map(([, first, last, nth, text]): LocatorFilter => {
    if (first !== undefined) return { first: true };
    if (last !== undefined) return { last: true };
    return nth === undefined ? { hasText: JSON.parse(text!) as string } : { nth: Number(nth) };
  });
  return filters.length === 0 ? {} : { filters };
}

/**
 * The element a locator of a recording finds, read back from its code without running it.
 *
 * @remarks
 * A recording writes its locators as the test charter recommends: by role and accessible name, label, test id or text,
 * inside a part of the page when the element repeats, each narrowed to the first, the last or the nth found, or to those
 * that hold a text. Only those are read; any other code gives nothing.
 *
 * @param code - The locator, as a step of a recording writes it, such as `page.getByRole("button", { name: "Pay" })`.
 * @returns The element; none for a code that is no such locator.
 */
export function locatorElement(code: string): LocatedElement | undefined {
  const match = LOCATOR.exec(code);
  if (match === null) return undefined;
  const [scopeRole, scopeName, scopeFilters, role, name, label, testId, text, filters] = match.slice(1);
  const read = (quoted: string | undefined) => (quoted === undefined ? undefined : (JSON.parse(quoted) as string));
  const within =
    scopeRole === undefined
      ? {}
      : { within: { role: read(scopeRole)!, ...(scopeName === undefined ? {} : { name: read(scopeName)! }), ...filtersOf(scopeFilters!) } };
  const narrowed = { ...within, ...filtersOf(filters!) };
  if (role !== undefined) return { role: read(role)!, ...(name === undefined ? {} : { name: read(name)! }), ...narrowed };
  if (label !== undefined) return { label: read(label)!, ...narrowed };
  if (testId !== undefined) return { testId: read(testId)!, ...narrowed };
  return { text: read(text)!, ...narrowed };
}
