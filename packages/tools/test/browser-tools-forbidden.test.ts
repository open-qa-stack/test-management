import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ForbiddenArea, ToolDefinition } from "@open-qa-stack/domain";
import { browserTools } from "../src/index.ts";
import { applications, ENV, page, screenshots } from "./browser-tools-support.ts";

/** What the people of the project forbid the agents in the shop. */
const FORBIDDEN: ForbiddenArea[] = [
  { name: "The second page", page: "/second" },
  { name: "Signing in", element: { role: "button", name: "Sign in" } },
  { name: "The email of the home page", page: "/", element: { label: "Email" } },
  { name: "The dialogs of the rows", page: "/rows", element: { role: "dialog" } },
  { name: "The form, in staging", page: "/form", environment: "staging" },
];

/** Runs `use` with the browser tools of the shop, which forbids what `FORBIDDEN` says, then closes the browser. */
async function withForbidden(use: (tool: (name: string) => ToolDefinition) => Promise<void>): Promise<void> {
  const [shop] = applications();
  const toolset = browserTools([{ ...shop!, forbidden: FORBIDDEN }], { environment: "local", env: ENV, screenshotsDir: screenshots });
  try {
    await use((name) => toolset.tools.find((found) => found.name === name)!);
  } finally {
    await toolset.close();
  }
}

const refused = (result: unknown): string => (result as { error: string }).error;

describe("what the people of the project forbid the agents", () => {
  it("is told in the description of each tool that acts, with the pages and the locator of each area of the environment", async () => {
    await withForbidden(async (tool) => {
      for (const name of ["goto", "click", "fill", "select_option", "check"])
        assert.match(
          tool(`shop_${name}`).description,
          / The people of the project forbid the agents, and the tool refuses: "The second page" \(pages \/second\); "Signing in" \(page\.getByRole\("button", \{ name: "Sign in", exact: true \}\)\); .*"The dialogs of the rows" \(pages \/rows, page\.getByRole\("dialog"\)\)\.$/,
        );
      assert.doesNotMatch(tool("shop_goto").description, /in staging/);
      assert.doesNotMatch(tool("shop_snapshot").description, /forbid/);
    });
  });

  it("refuses to open a page forbidden, saying what to do, and opens the others, those forbidden in another environment too", async () => {
    await withForbidden(async (tool) => {
      assert.equal(
        refused(await tool("shop_goto").execute({ url: "/second?x=1" })),
        'Nothing was done: the people of the project forbid the agents "The second page", the page /second. Do not look for another way to it: carry on without it, and if the task cannot be done without it, say so in your result.',
      );
      assert.match(await page(tool), /My Policies/);
      assert.equal(((await tool("shop_goto").execute({ url: "/form" })) as { code: string }).code, 'await page.goto("/form");');
      assert.match(await page(tool), /button "Send"/);
      await assert.rejects(tool("shop_goto").execute({ url: "http://[" }));
    });
  });

  it("acts on no element of a page forbidden, where a link led", async () => {
    await withForbidden(async (tool) => {
      await tool("shop_click").execute({ target: { role: "link", name: "Second" } });
      assert.match(refused(await tool("shop_click").execute({ target: { role: "heading", name: "Second page" } })), /"The second page", the page \/second\./);
    });
  });

  it("acts on no element forbidden nor inside a zone forbidden, on the pages the area covers, and on the others", async () => {
    await withForbidden(async (tool) => {
      assert.match(
        refused(await tool("shop_click").execute({ target: { role: "button", name: "Sign in" } })),
        /"Signing in", page\.getByRole\("button", \{ name: "Sign in", exact: true \}\)\./,
      );
      assert.match(refused(await tool("shop_fill").execute({ target: { label: "Email" }, value: "eve@example.com" })), /"The email of the home page"/);
      assert.equal(
        ((await tool("shop_fill").execute({ target: { label: "Promo" }, value: "x" })) as { code: string }).code,
        'await page.getByLabel("Promo", { exact: true }).fill("x");',
      );
      await tool("shop_goto").execute({ url: "/rows" });
      assert.match(
        refused(await tool("shop_click").execute({ target: { role: "button", name: "Close", within: { role: "dialog" } } })),
        /"The dialogs of the rows"/,
      );
      assert.ok(
        "code" in ((await tool("shop_click").execute({ target: { role: "button", name: "Manage", within: { role: "row", name: "Lena" } } })) as object),
      );
    });
  });
});
