import type { DesignatedElement } from "../config/types.ts";

/** A string as JSON writes it. */
const QUOTED = String.raw`"(?:[^"\\]|\\.)*"`;

/** The part of the page a locator starts in: `page`, or a role and a name inside it. */
const SCOPE = String.raw`page(?:\.getByRole\((${QUOTED})(?:, \{ name: (${QUOTED}) \})?\))?`;

/** The element itself: by role and name, label, test id or text. */
const ELEMENT = [
  String.raw`getByRole\((${QUOTED})(?:, \{ name: (${QUOTED})(?:, exact: true)? \})?\)`,
  String.raw`getByLabel\((${QUOTED}), \{ exact: true \}\)`,
  String.raw`getByTestId\((${QUOTED})\)`,
  String.raw`getByText\((${QUOTED}), \{ exact: true \}\)`,
].join("|");

const LOCATOR = new RegExp(`^${SCOPE}\\.(?:${ELEMENT})$`);

/**
 * The element a locator of a recording finds, read back from its code without running it.
 *
 * @remarks
 * A recording writes its locators as the test charter recommends: by role and accessible name, label, test id or text,
 * inside a part of the page when the element repeats. Only those are read; any other code gives nothing.
 *
 * @param code - The locator, as a step of a recording writes it, such as `page.getByRole("button", { name: "Pay" })`.
 * @returns The element; none for a code that is no such locator.
 */
export function locatorElement(code: string): DesignatedElement | undefined {
  const match = LOCATOR.exec(code);
  if (match === null) return undefined;
  const [scopeRole, scopeName, role, name, label, testId, text] = match
    .slice(1)
    .map((quoted) => (quoted === undefined ? undefined : (JSON.parse(quoted) as string)));
  const within = scopeRole === undefined ? {} : { within: { role: scopeRole, ...(scopeName === undefined ? {} : { name: scopeName }) } };
  if (role !== undefined) return { role, ...(name === undefined ? {} : { name }), ...within };
  if (label !== undefined) return { label, ...within };
  if (testId !== undefined) return { testId, ...within };
  return { text: text!, ...within };
}
