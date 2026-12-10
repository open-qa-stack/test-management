/** What the page says about an element, beyond its role and name. */
export interface ElementFacts {
  /** Its `data-testid`. */
  readonly testId: string | null;
  /** Its first label, or its `aria-label`. */
  readonly label: string | null;
  /** Its `placeholder`: what a field the page gives neither a name nor a label is found by. */
  readonly placeholder: string | null;
  /** Its text, with spaces collapsed as Playwright's text locator does. */
  readonly text: string;
  /** The first text it shows, such as the placeholder of a list before its options; empty when it holds none. */
  readonly lead: string;
}

/** A walk through the texts an element holds, in the order of the page. */
interface TextWalk {
  /** The next text, `null` after the last. */
  nextNode(): { readonly textContent: string | null } | null;
}

/** What `readFacts` reads of an element; the package is typed without the DOM library. */
export interface PageElement {
  /** The value of an attribute, or `null`. */
  getAttribute(name: string): string | null;
  /** The labels of a form field; absent on other elements. */
  readonly labels?: ArrayLike<{ readonly textContent: string | null }> | null;
  /** The text of the element and its descendants. */
  readonly textContent: string | null;
  /** The document that holds it, which walks through its texts; absent on an element out of a page. */
  readonly ownerDocument?: { createTreeWalker(root: unknown, whatToShow: number): TextWalk } | null;
}

/**
 * Reads what identifies an element besides its role and name. Runs in the page.
 *
 * @param element - The element.
 * @returns Its first label (or its `aria-label`), its test id, its text and the first text it shows.
 */
export function readFacts(element: PageElement): ElementFacts {
  const label = element.labels?.[0]?.textContent?.trim() ?? element.getAttribute("aria-label");
  const collapsed = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
  // 4 is NodeFilter.SHOW_TEXT: the function runs in the page, and holds everything it uses.
  const texts = element.ownerDocument?.createTreeWalker(element, 4);
  let lead = "";
  for (let node = texts?.nextNode(); lead === "" && node !== null && node !== undefined; node = texts!.nextNode()) lead = collapsed(node.textContent);
  return {
    testId: element.getAttribute("data-testid"),
    label: label === "" ? null : label,
    placeholder: element.getAttribute("placeholder") || null,
    text: collapsed(element.textContent),
    lead,
  };
}

/**
 * Tells whether a locator found the element of the snapshot rather than another one. Runs in the page.
 *
 * @param found - The element the locator found.
 * @param expected - The element of the snapshot.
 * @returns Whether they are the same element.
 */
export function sameElement(found: unknown, expected: unknown): boolean {
  return found === expected;
}

/** What `holdsOne` reads of an element; the package is typed without the DOM library. */
export interface Holder {
  /** Whether it is a node, or holds it. */
  contains(other: unknown): boolean;
}

/**
 * Tells whether one of some elements holds one of others, or is it. Runs in the page.
 *
 * @param holders - The elements that may hold.
 * @param inside - The elements that may be held.
 * @returns Whether one of `holders` holds one of `inside`, or is it.
 */
export function holdsOne(holders: readonly Holder[], inside: readonly unknown[]): boolean {
  return inside.some((element) => holders.some((holder) => holder.contains(element)));
}
