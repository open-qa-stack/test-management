import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { UnknownBrowserError, type BrowserContext } from "@open-qa-stack/domain";
import { SHARED_BROWSER_TOOL, sharedBrowserTool } from "../src/common/shared-browser-tool.ts";

const SHOWN: BrowserContext = {
  application: "shop",
  environment: "local",
  page: { url: "http://localhost:3000/orders", title: "Orders" },
  designated: { element: { role: "button", name: "Ask" }, code: 'page.getByRole("button", { name: "Ask" })' },
  snapshot: '- heading "Orders"',
};

describe("the tool an agent reads again the browser the person showed it with", () => {
  it("answers the page the browser shows now, and what it shows", async () => {
    const tool = sharedBrowserTool(async () => SHOWN);
    assert.equal(tool.name, SHARED_BROWSER_TOOL);
    assert.deepEqual(await tool.execute({}), {
      application: "shop",
      environment: "local",
      url: "http://localhost:3000/orders",
      title: "Orders",
      snapshot: '- heading "Orders"',
    });
  });

  it("says why the browser cannot be read, and to work from the request", async () => {
    const tool = sharedBrowserTool(() => Promise.reject(new UnknownBrowserError("b-1")));
    const { error } = (await tool.execute({})) as { error: string };
    assert.match(error, /^The browser cannot be read: .*b-1.* Work from what the request tells of it\.$/);
  });
});
