import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ImageToolResult, UnknownBrowserError, type BrowserContext } from "@open-qa-stack/domain";
import { SHARED_BROWSER_TOOL, sharedBrowserTool } from "../src/common/shared-browser-tool.ts";

const SHOWN: BrowserContext = {
  application: "shop",
  environment: "local",
  page: { url: "http://localhost:3000/orders", title: "Orders" },
  designated: { element: { role: "button", name: "Ask" }, code: 'page.getByRole("button", { name: "Ask" })' },
  snapshot: '- heading "Orders"',
};
const READ = { application: "shop", environment: "local", url: "http://localhost:3000/orders", title: "Orders", snapshot: '- heading "Orders"' };
/** The smallest PNG image: one pixel. */
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));

describe("the tool an agent reads again the browser the person showed it with", () => {
  it("answers the page the browser shows now, what it shows, and its screenshot", async () => {
    const tool = sharedBrowserTool({ context: async () => SHOWN, capture: async () => PNG });
    assert.equal(tool.name, SHARED_BROWSER_TOOL);
    const result = (await tool.execute({})) as ImageToolResult;
    assert.ok(result instanceof ImageToolResult);
    assert.deepEqual([result.value, result.pngs], [READ, [PNG]]);
  });

  it("answers without a screenshot when none can be taken, saying why", async () => {
    const tool = sharedBrowserTool({ context: async () => SHOWN, capture: () => Promise.reject(new Error("Target closed.")) });
    assert.deepEqual(await tool.execute({}), { ...READ, imageNotShown: "The screenshot could not be taken: Target closed." });
  });

  it("says why the browser cannot be read, and to work from the request", async () => {
    const tool = sharedBrowserTool({ context: () => Promise.reject(new UnknownBrowserError("b-1")), capture: async () => PNG });
    const { error } = (await tool.execute({})) as { error: string };
    assert.match(error, /^The browser cannot be read: .*b-1.* Work from what the request tells of it\.$/);
  });
});
