/**
 * A character of an icon font, as a pattern writes it: one of the private-use areas of Unicode, which each font
 * draws as it likes — that of the basic plane, then the last two planes by their surrogate pairs, so that the
 * pattern needs no flag.
 *
 * @remarks
 * A page that draws an icon before the text of a button gives that character to its accessible name. A model
 * that copies such a name writes a space in its place, or nothing: a locator that holds one is a locator no
 * model writes.
 */
export const ICON = String.raw`(?:[-]|[\uDB80-\uDBFF][\uDC00-\uDFFF])`;

const ONE_ICON = new RegExp(ICON);
const EACH_ICON = new RegExp(ICON, "g");

/**
 * Tells whether a text holds a character of an icon font.
 *
 * @param text - The text, such as the accessible name of an element.
 * @returns `true` when it holds one.
 */
export function holdsIcon(text: string): boolean {
  return ONE_ICON.test(text);
}

/**
 * Reads a text as a model copies it at best: a space in place of each character of an icon font.
 *
 * @param text - The text.
 * @returns The text without those characters.
 */
export function withoutIcons(text: string): string {
  return text.replaceAll(EACH_ICON, " ");
}

/**
 * Reads the part of a text a person reads: the longest of the parts the characters of an icon font cut it
 * into, spaces collapsed. An element holds that part whole, wherever its icons are and wherever they come
 * from, its text or its style.
 *
 * @param text - The text.
 * @returns That part; empty for a text of icons alone.
 */
export function readablePart(text: string): string {
  return text
    .split(EACH_ICON)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .reduce((longest, part) => (part.length > longest.length ? part : longest), "");
}
