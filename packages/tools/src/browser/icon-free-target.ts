import type { Page } from "playwright-core";
import { holdsIcon, ICON, readablePart } from "./icon-text.ts";
import { targetCode, type Target, type TargetScope } from "./target.ts";

/** A text as a locator writes it: its readable part when it holds a character of an icon font. */
const written = (text: string): string => (holdsIcon(text) ? readablePart(text) : text);

/**
 * Writes a target without the characters of an icon font, which a model copies as a space or leaves out: the
 * locator a tool runs is then the one its `code` gives a test to write.
 *
 * @remarks
 * A name that holds such a character cannot be matched exactly without it: its element is found by its role
 * and the text a person reads in it, as an element without a name is, or by its role alone when its name is
 * an icon and nothing else. A text the element holds, the name of the part of the page that holds it — a part
 * of which is enough — a label and a text keep their readable part. A label or a text of icons alone has none,
 * and is left as given.
 *
 * @param target - The element, as a model, a harness or the page gives it.
 * @returns The target a test can write; the same one when it holds no such character.
 */
export function iconFree(target: Target): Target {
  if (!holdsIcon(targetCode(target))) return target;
  const scoped = target.within === undefined ? target : { ...target, within: scopeWritten(target.within) };
  if ("role" in scoped) return roleWritten(scoped);
  if ("label" in scoped) return { ...scoped, label: written(scoped.label) || scoped.label };
  if ("text" in scoped) return { ...scoped, text: written(scoped.text) || scoped.text };
  return scoped;
}

/** A target by role, its name given up for the text it holds when that name holds a character of an icon font. */
function roleWritten(target: Extract<Target, { role: string }>): Target {
  const { name, hasText, ...found } = target;
  const iconed = name !== undefined && holdsIcon(name);
  const held = written(hasText ?? (iconed ? name : ""));
  return { ...found, ...(name === undefined || iconed ? {} : { name }), ...(held === "" ? {} : { hasText: held }) };
}

/** The part of the page that holds an element, named by the readable part of its name, or by its role alone when it has none. */
function scopeWritten(scope: TargetScope): TargetScope {
  if (scope.name === undefined || !holdsIcon(scope.name)) return scope;
  const { name, ...found } = scope;
  const part = readablePart(name);
  return part === "" ? found : { ...found, name: part };
}

/**
 * Says, of a role and a name that match no element, that the page shows elements of that role with that name
 * and an icon: the name was copied without a character no locator writes.
 *
 * @param page - The page.
 * @param role - The role looked for.
 * @param name - The name that matched no element.
 * @returns The sentence, after a space; empty when the page shows no such element.
 */
export async function iconNamed(page: Page, role: string, name: string): Promise<string> {
  const gap = `(?:${ICON}|\\s)`;
  const words = name.split(new RegExp(`${gap}+`)).filter((word) => word !== "");
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const named = new RegExp(`^(?=.*${ICON})${gap}*${escaped.join(`${gap}+`)}${gap}*$`);
  const count = await page.getByRole(role as Parameters<Page["getByRole"]>[0], { name: named }).count();
  return count === 0
    ? ""
    : ` The page shows ${count} ${role} named so but for an icon, a character no locator can write: use the locator the snapshot gives its line.`;
}
