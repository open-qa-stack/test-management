/** The role and accessible name a page gives an element, as far as its markup tells them. */
export interface ElementRole {
  readonly role: string;
  readonly name: string;
}

/** What `readRole` reads of an element; the package is typed without the DOM library. */
export interface RoleElement {
  readonly tagName: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  /** The labels of a form field; absent on other elements. */
  readonly labels?: ArrayLike<{ readonly textContent: string | null }> | null;
  readonly textContent: string | null;
}

/**
 * Reads the role and the accessible name of an element from its markup: its own role, else the one its tag implies,
 * and its label, else its text. Runs in the page.
 *
 * @remarks
 * It is a guess, which the locator built from it checks: a locator that does not find this element alone is not kept.
 *
 * @param element - The element.
 * @returns Its role and name; `null` for an element whose markup implies no role.
 */
export function readRole(element: RoleElement): ElementRole | null {
  const tag = element.tagName.toLowerCase();
  const type = (element.getAttribute("type") ?? "text").toLowerCase();
  const implied: Record<string, string | undefined> = {
    button: "button",
    a: element.hasAttribute("href") ? "link" : undefined,
    textarea: "textbox",
    select: element.hasAttribute("multiple") ? "listbox" : "combobox",
    h1: "heading",
    h2: "heading",
    h3: "heading",
    h4: "heading",
    h5: "heading",
    h6: "heading",
    img: element.hasAttribute("alt") ? "img" : undefined,
    input:
      (
        {
          button: "button",
          submit: "button",
          reset: "button",
          checkbox: "checkbox",
          radio: "radio",
          range: "slider",
          number: "spinbutton",
          search: "searchbox",
        } as Record<string, string | undefined>
      )[type] ?? (type === "hidden" || type === "password" ? undefined : "textbox"),
  };
  const role = element.getAttribute("role")?.trim().split(/\s+/)[0] ?? implied[tag];
  if (role === undefined || role === "") return null;
  const collapse = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
  const name =
    collapse(element.getAttribute("aria-label")) ||
    collapse(element.labels?.[0]?.textContent) ||
    collapse(tag === "img" ? element.getAttribute("alt") : tag === "input" ? element.getAttribute("value") : element.textContent);
  return { role, name };
}
