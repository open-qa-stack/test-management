import type { BrowserContext } from "./shared-browser.ts";

/**
 * What the agents are told, after the words of the person, when they ask something of a page they show them on a
 * browser of the instance, or of an element they designate on it: the page, the element, and what the page shows.
 *
 * @param context - The browser, as the agents are shown it.
 * @returns What the agents are told of the browser.
 */
export function browserBrief(context: BrowserContext): string {
  const { application, environment, page, designated, snapshot } = context;
  const element =
    designated === undefined
      ? ""
      : designated.code === undefined
        ? " The person designates on it an element no locator tells apart: what they ask is about it."
        : ` The person designates on it the element ${designated.code}: what they ask is about it.`;
  return [
    `The person shows the agents a page of the application ${application}, in the environment ${environment}, on a browser of the instance: ${page.title} (${page.url}).${element}`,
    `What the page shows, as its accessibility tree, with the locator of each element one acts on:\n${snapshot}`,
  ].join("\n\n");
}
