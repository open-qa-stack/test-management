import { ImageToolResult, type SharedBrowserReader, type ToolDefinition } from "@open-qa-stack/domain";

/** The name of the tool an agent reads again the browser a person showed it with. */
export const SHARED_BROWSER_TOOL = "read_shared_browser";

/**
 * The tool an agent reads again, as it is now, the browser of the instance the person asked the session from: the page
 * it shows may have changed since the request told it.
 *
 * @param reader - Reads the browser as it is now.
 * @returns The tool, which answers the page and what it shows, with a screenshot for a model that reads images, or why
 * the browser cannot be read.
 */
export function sharedBrowserTool(reader: SharedBrowserReader): ToolDefinition {
  return {
    name: SHARED_BROWSER_TOOL,
    description:
      "Reads again the browser the person showed you when they asked the session: the page it shows now, and what it shows, as its accessibility tree with the locator of each element one acts on, and a screenshot when you read images. The person may have moved on since the request.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => {
      let read: Readonly<Record<string, unknown>>;
      try {
        const { application, environment, page, snapshot } = await reader.context();
        read = { application, environment, url: page.url, title: page.title, snapshot };
      } catch (error) {
        return { error: `The browser cannot be read: ${(error as Error).message} Work from what the request tells of it.` };
      }
      try {
        return new ImageToolResult(read, await reader.capture());
      } catch (error) {
        return ImageToolResult.withheld(read, `The screenshot could not be taken: ${(error as Error).message}`);
      }
    },
  };
}
