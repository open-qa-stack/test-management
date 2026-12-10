/** A pattern a text is matched with, as a regular expression writes it: its source and its flags. */
export interface TextPattern {
  readonly pattern: string;
  readonly flags: string;
}

/** What a text is matched with: a text held whatever its case, or a pattern. */
export type TextMatch = string | TextPattern;

/** An element by how a locator finds it: by role and accessible name, label, placeholder, test id or text, or by a CSS selector. */
export type FoundElement =
  | { readonly role: string; readonly name?: string }
  | { readonly label: string }
  | { readonly placeholder: string }
  | { readonly testId: string }
  | { readonly text: string }
  | { readonly css: string };

/** An element looked for inside each element found, which these must hold or not: found as an element is, narrowed or not. */
export type HeldElement = FoundElement & { readonly filters?: readonly LocatorFilter[] };

/**
 * What narrows what a part of a locator finds: the first or the last of them, the nth from 0, those that hold a text or
 * not, those that hold an element or not, or those visible or not.
 */
export type LocatorFilter =
  | { readonly first: true }
  | { readonly last: true }
  | { readonly nth: number }
  | { readonly hasText: TextMatch }
  | { readonly hasNotText: TextMatch }
  | { readonly has: HeldElement }
  | { readonly hasNot: HeldElement }
  | { readonly visible: boolean };

/** An element as a locator of a recording finds it, it and the part of the page it is looked in narrowed or not. */
export type LocatedElement = HeldElement & {
  readonly within?: { readonly role: string; readonly name?: string; readonly filters?: readonly LocatorFilter[] };
};

/** A string as JSON writes it. */
export const QUOTED = String.raw`"(?:[^"\\]|\\.)*"`;
/** A regular expression as JavaScript writes it, its source then its flags. */
export const PATTERN = String.raw`/((?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+)/([dgimsuvy]*)`;

/** An element, each by how it is found, at the place it is read from. */
const ELEMENTS: readonly [RegExp, (found: readonly string[]) => FoundElement][] = [
  [new RegExp(String.raw`\.getByRole\((${QUOTED})(?:, \{ name: (${QUOTED})(, exact: true)? \})?\)`, "y"), ([role, name]) => named(role!, name)],
  [new RegExp(String.raw`\.getByLabel\((${QUOTED}), \{ exact: true \}\)`, "y"), ([label]) => ({ label: read(label!) })],
  [new RegExp(String.raw`\.getByPlaceholder\((${QUOTED}), \{ exact: true \}\)`, "y"), ([placeholder]) => ({ placeholder: read(placeholder!) })],
  [new RegExp(String.raw`\.getByTestId\((${QUOTED})\)`, "y"), ([testId]) => ({ testId: read(testId!) })],
  [new RegExp(String.raw`\.getByText\((${QUOTED}), \{ exact: true \}\)`, "y"), ([text]) => ({ text: read(text!) })],
  [new RegExp(String.raw`\.locator\((${QUOTED})\)`, "y"), ([css]) => ({ css: read(css!) })],
];

/** Each filter, at the place it is read from; that of an element held is read apart, as it holds one. */
const FILTERS: readonly [RegExp, (found: readonly string[]) => LocatorFilter][] = [
  [/\.first\(\)/y, () => ({ first: true })],
  [/\.last\(\)/y, () => ({ last: true })],
  [/\.nth\((\d+)\)/y, ([nth]) => ({ nth: Number(nth) })],
  [new RegExp(String.raw`\.filter\(\{ hasText: (?:(${QUOTED})|${PATTERN}) \}\)`, "y"), ([text, ...pattern]) => ({ hasText: textOf(text, pattern) })],
  [new RegExp(String.raw`\.filter\(\{ hasNotText: (?:(${QUOTED})|${PATTERN}) \}\)`, "y"), ([text, ...pattern]) => ({ hasNotText: textOf(text, pattern) })],
  [/\.filter\(\{ visible: (true|false) \}\)/y, ([visible]) => ({ visible: visible === "true" })],
];

/** Where an element held starts, and where it ends. */
const HOLDS = /\.filter\(\{ (has|hasNot): page/y;
const HELD_END = / \}\)/y;

/** A string read back from JSON. */
const read = (quoted: string) => JSON.parse(quoted) as string;

/** An element by its role, and its name when it has one. */
const named = (role: string, name: string | undefined) => ({ role: read(role), ...(name === undefined ? {} : { name: read(name) }) });

/**
 * A text matched, read back from its code: a quoted text, or a pattern.
 *
 * @param text - The text as JSON writes it; none for a pattern.
 * @param pattern - The source and the flags of the pattern, as {@link PATTERN} finds them.
 * @returns The text, or the pattern.
 */
export const textOf = (text: string | undefined, [pattern, flags]: readonly (string | undefined)[]): TextMatch =>
  text === undefined ? { pattern: pattern!, flags: flags! } : read(text);

/**
 * The code of a text matched: quoted, or a pattern as JavaScript writes it.
 *
 * @param text - The text, or the pattern.
 * @returns Its code, such as `"Lyon"` or `/lyon/i`.
 */
export const textCode = (text: TextMatch): string => (typeof text === "string" ? JSON.stringify(text) : `/${text.pattern}/${text.flags}`);

/** A cursor on the code of a locator, which reads it a part after the other. */
class LocatorReader {
  readonly #code: string;
  #at = 0;

  public constructor(code: string) {
    this.#code = code;
  }

  /** Whether the code is read to its end. */
  public get done(): boolean {
    return this.#at === this.#code.length;
  }

  /** What a pattern finds where the cursor is, which it moves past; none when it finds nothing there. */
  public take(pattern: RegExp): string[] | undefined {
    pattern.lastIndex = this.#at;
    const found = pattern.exec(this.#code);
    if (found === null) return undefined;
    this.#at = pattern.lastIndex;
    return found.slice(1);
  }

  /** The element where the cursor is, and the filters after it; none when no element is there. */
  public part(held: boolean): { readonly element: FoundElement; readonly found: readonly string[]; readonly filters: LocatorFilter[] } | undefined {
    for (const [pattern, element] of ELEMENTS) {
      const found = this.take(pattern);
      if (found !== undefined) return { element: element(found), found, filters: this.filters(held) };
    }
    return undefined;
  }

  /** The filters where the cursor is, in order; in an element held, none holds an element in turn. */
  private filters(held: boolean): LocatorFilter[] {
    const filters: LocatorFilter[] = [];
    for (let filter = this.filter(held); filter !== undefined; filter = this.filter(held)) filters.push(filter);
    return filters;
  }

  /** The filter where the cursor is; none when none is there. */
  private filter(held: boolean): LocatorFilter | undefined {
    for (const [pattern, filter] of FILTERS) {
      const found = this.take(pattern);
      if (found !== undefined) return filter(found);
    }
    const holds = held ? undefined : this.take(HOLDS);
    const inner = holds === undefined ? undefined : this.part(true);
    if (inner === undefined || this.take(HELD_END) === undefined) return undefined;
    const element: HeldElement = { ...inner.element, ...narrowedBy(inner.filters) };
    return holds![0] === "has" ? { has: element } : { hasNot: element };
  }
}

/** The filters of a part, when it has any. */
const narrowedBy = (filters: readonly LocatorFilter[]): { readonly filters?: readonly LocatorFilter[] } => (filters.length === 0 ? {} : { filters });

/**
 * The element a locator of a recording finds, read back from its code without running it.
 *
 * @remarks
 * A recording writes its locators as the test charter recommends: by role and accessible name, label, test id or text,
 * or by a CSS selector when the trace of a test found it by one; inside a part of the page, by its role and name, when
 * the element repeats; each narrowed to the first, the last or the nth found, to those that hold a text or a pattern or
 * not, to those that hold an element or not, or to those visible or not. Only those are read; any other code gives
 * nothing.
 *
 * @param code - The locator, as a step of a recording writes it, such as `page.getByRole("button", { name: "Pay" })`.
 * @returns The element; none for a code that is no such locator.
 */
export function locatorElement(code: string): LocatedElement | undefined {
  const reader = new LocatorReader(code);
  if (reader.take(/page/y) === undefined) return undefined;
  const first = reader.part(false);
  const second = first === undefined || reader.done ? undefined : reader.part(false);
  if (first === undefined || !reader.done) return undefined;
  if (second === undefined) return { ...first.element, ...narrowedBy(first.filters) };
  // The part of the page an element is looked in is found by its role, and its name held.
  const [role, name, exact] = first.found;
  if (!("role" in first.element) || exact !== undefined) return undefined;
  return { ...second.element, ...narrowedBy(second.filters), within: { ...named(role!, name), ...narrowedBy(first.filters) } };
}
