import type { BrowserContext } from "./shared-browser.ts";

/**
 * What a session asks, when the person asks the agents something of a page they show them on a browser of the
 * instance, or of an element they designate on it: their words, then the page, the element, and what the page shows.
 *
 * @param request - What the person asks, in their words.
 * @param context - The browser, as the agents are shown it.
 * @returns What the session asks.
 */
export function browserBrief(request: string, context: BrowserContext): string {
  const { application, environment, page, designated, snapshot } = context;
  const element =
    designated === undefined
      ? ""
      : designated.code === undefined
        ? " The person designates on it an element no locator tells apart: what they ask is about it."
        : ` The person designates on it the element ${designated.code}: what they ask is about it.`;
  return [
    request,
    `The person shows the agents a page of the application ${application}, in the environment ${environment}, on a browser of the instance: ${page.title} (${page.url}).${element}`,
    `What the page shows, as its accessibility tree, with the locator of each element one acts on:\n${snapshot}`,
  ].join("\n\n");
}
