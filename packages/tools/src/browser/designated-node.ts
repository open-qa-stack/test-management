import type { Page } from "playwright-core";
import { BrowsingRefusedError, type Designation } from "@open-qa-stack/domain";
import { recordedNode } from "./page-scripts.ts";
import { elementTarget } from "./recommended-target.ts";
import { shortText } from "./short-text.ts";
import { targetCode } from "./target.ts";

/**
 * How a test finds an element of a page rrweb records, designated by the node rrweb gave it in the document a person
 * sees, without acting on it.
 *
 * @param page - The page.
 * @param shown - The generation of the document the page shows now.
 * @param generation - The generation of the document the person saw.
 * @param node - The node of the element in that document.
 * @returns Where the page is, with the element and its locator when a locator tells it apart.
 * @throws {@link BrowsingRefusedError} when the person saw a document past, or the element is no longer on the page.
 */
export async function designatedNode(page: Page, shown: number, generation: number, node: number): Promise<Designation> {
  if (generation !== shown) throw new BrowsingRefusedError("The page changed since it was shown: designate the element again as it is now.");
  const element = (await page.evaluateHandle(recordedNode, node)).asElement();
  if (element === null) throw new BrowsingRefusedError("That element is no longer on the page: designate it again as it is now.");
  try {
    const target = await elementTarget(page, element);
    const where = { url: page.url(), title: shortText(await page.title()) };
    if (target === undefined) return { page: where };
    // What designates the element is kept, without what only tells how a tool matches it.
    const { exact: _exact, ...designated } = target;
    return { page: where, element: designated, code: targetCode(target) };
  } finally {
    await element.dispose();
  }
}
