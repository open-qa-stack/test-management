import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { chromium } from "playwright-core";
import { BrowserSession } from "../src/browser/browser-session.ts";
import { ACTION_TIMEOUT_MS, MISSING_TIMEOUT_MS, NAVIGATION_TIMEOUT_MS } from "../src/browser/browser-tools.ts";
import { browserTools } from "../src/index.ts";
import { ENV, site, screenshots, applications, withTools, page, reject, line } from "./browser-tools-support.ts";

describe("criterion 3 — actions use the recommended locators, and a failed action says why with the page", () => {
  it("fills and clicks by role, label, placeholder and test id", async () => {
    await withTools(async (tool) => {
      const codes = [
        await tool("shop_fill").execute({ target: { label: "Email" }, value: "eve@example.com" }),
        await tool("shop_fill").execute({ target: { label: "Promo" }, value: 'SPRING "24"' }),
        await tool("shop_fill").execute({ target: { placeholder: "Date of Birth" }, value: "1990-05-17" }),
        await tool("shop_click").execute({ target: { role: "button", name: "Sign in" } }),
        await tool("shop_click").execute({ target: { testId: "delete-1" } }),
        await tool("shop_click").execute({ target: { text: "Card" } }),
      ].map((result) => (result as { code: string }).code);
      assert.deepEqual(codes, [
        'await page.getByLabel("Email", { exact: true }).fill("eve@example.com");',
        'await page.getByLabel("Promo", { exact: true }).fill("SPRING \\"24\\"");',
        'await page.getByPlaceholder("Date of Birth", { exact: true }).fill("1990-05-17");',
        'await page.getByRole("button", { name: "Sign in", exact: true }).click();',
        'await page.getByTestId("delete-1").click();',
        'await page.getByText("Card", { exact: true }).click();',
      ]);
      const text = await page(tool);
      assert.match(text, /paragraph \[ref=e\d+\]: Hello eve@example\.com$/m);
      assert.match(text, /textbox "Promo Code" \[ref=e\d+\]: SPRING "24" →/);
      assert.match(text, /: Card opened/);
    });
  });

  it("finds a list without a name by the text it shows, opens it and clicks its option, and says so to who takes it for a select element", async () => {
    await withTools(async (tool) => {
      await tool("shop_goto").execute({ url: "/lists" });
      const closed = await page(tool);
      assert.match(line(closed, "- listbox"), /→ page\.getByRole\("listbox"\)\.filter\(\{ hasText: "Insurance Type" \}\)$/);
      // The name of a target is the accessible name, which these lists lack.
      await reject(
        tool("shop_select_option").execute({ target: { role: "listbox", name: "Insurance Type" }, option: "Car Insurance" }),
        /^page\.getByRole\("listbox", \{ name: "Insurance Type", exact: true \}\) matches no element\. The page shows 2 listbox without a name: the name of a target is the accessible name, not the text beside it\. Use the locator the snapshot gives its line\.\n/,
      );
      const list = { role: "listbox", hasText: "Insurance Type" };
      await reject(
        tool("shop_select_option").execute({ target: list, option: "Car Insurance" }),
        /^page\.getByRole\("listbox"\)\.filter\(\{ hasText: "Insurance Type" \}\) is no select element: its options are elements of the page\. Click it to open its list, take a snapshot, then click the option the snapshot shows\.\n/,
      );
      const opened = (await tool("shop_click").execute({ target: list })) as { code: string };
      assert.equal(opened.code, 'await page.getByRole("listbox").filter({ hasText: "Insurance Type" }).click();');
      assert.match(line(await page(tool), 'option "Car Insurance"'), /→ page\.getByRole\("option", \{ name: "Car Insurance", exact: true \}\)$/);
      await tool("shop_click").execute({ target: { role: "option", name: "Car Insurance" } });
      assert.match(line(await page(tool), "- listbox"), /→ page\.getByRole\("listbox"\)\.filter\(\{ hasText: "Car Insurance" \}\)$/);
    });
  });

  it("acts on an element an icon font names by a locator without its icon, and says of a name copied without it that an icon is missing", async () => {
    await withTools(
      async (tool) => {
        await tool("shop_goto").execute({ url: "/icons" });
        // A model copies the icon of a name as nothing, or as a space: the name then is that of no element.
        for (const name of ["Customers", " Customers"])
          await reject(
            tool("shop_click").execute({ target: { role: "link", name } }),
            new RegExp(
              String.raw`^page\.getByRole\("link", \{ name: "${name}", exact: true \}\) matches no element\. The page shows 1 link named so but for an icon, a character no locator can write: use the locator the snapshot gives its line\.\n\nThe page is now at`,
            ),
          );
        await reject(
          tool("shop_click").execute({ target: { role: "button", name: " " } }),
          /^page\.getByRole\("button", \{ name: " ", exact: true \}\) matches no element\. The page shows 4 button named so but for an icon, /,
        );
        // A name no element has, with an icon or without, is only missing.
        await reject(
          tool("shop_click").execute({ target: { role: "link", name: 'Quotes "of" (May) >> all' } }),
          /^page\.getByRole\("link", \{ name: "Quotes \\"of\\" \(May\) >> all", exact: true \}\) matches no element\.\n\nThe page is now at/,
        );
        // The target the snapshot gives finds the element; so does its name with the icon, written the same way.
        const removal = { role: "button", hasText: "Delete" };
        const asked = (await tool("shop_click").execute({ target: removal })) as { error: string };
        assert.match(asked.error, /^Nothing was clicked: "Delete" may remove data of the application/);
        assert.deepEqual(await tool("shop_click").execute({ target: { role: "button", name: " Delete" } }), asked);
        const removed = (await tool("shop_click").execute({ target: removal, confirm: true })) as { code: string };
        assert.equal(removed.code, 'await page.getByRole("button").filter({ hasText: "Delete" }).click();');
        assert.match(await page(tool), /paragraph \[ref=\w+\]: Removed$/m);
        const row = { role: "row", name: " Lena Veldane" };
        const edited = (await tool("shop_click").execute({ target: { role: "button", name: "", within: row } })) as { code: string };
        assert.equal(edited.code, 'await page.getByRole("row", { name: "Lena Veldane" }).getByRole("button").click();');
        assert.match(await page(tool), /paragraph \[ref=\w+\]: Editing Lena$/m);
        assert.match(((await tool("shop_snapshot").execute({ within: row })) as { page: string }).page, /^- row \[ref=\w+\]:\n/);
        const opened = (await tool("shop_click").execute({ target: { role: "link", name: " Customers" } })) as { code: string; url: string };
        assert.deepEqual(opened, {
          url: `${site.origin}/second`,
          title: "/second",
          code: 'await page.getByRole("link").filter({ hasText: "Customers" }).click();',
        });
      },
      { actionTimeoutMs: 300 },
    );
  });

  it("chooses an option, checks a box, and waits for an element, a hidden one or an address", async () => {
    await withTools(async (tool) => {
      const codes = [
        await tool("shop_select_option").execute({ target: { role: "combobox", name: "Kind" }, option: "Car" }),
        await tool("shop_check").execute({ target: { role: "checkbox" }, checked: false }),
        await tool("shop_check").execute({ target: { role: "checkbox" }, checked: true }),
      ].map((result) => (result as { code: string }).code);
      assert.deepEqual(codes, [
        'await page.getByRole("combobox", { name: "Kind", exact: true }).selectOption("Car");',
        'await page.getByRole("checkbox").uncheck();',
        'await page.getByRole("checkbox").check();',
      ]);
      await tool("shop_wait_for").execute({ target: { text: "Banner" } });
      await tool("shop_click").execute({ target: { role: "button", name: "Dismiss" } });
      await tool("shop_wait_for").execute({ target: { text: "Banner" }, state: "hidden" });
      const text = await page(tool);
      assert.match(text, /option "Car" \[selected\]/);
      assert.match(text, /checkbox \[checked\]/);
      await tool("shop_click").execute({ target: { role: "link", name: "Second" } });
      assert.deepEqual(await tool("shop_wait_for").execute({ urlIncludes: "/second" }), { url: `${site.origin}/second`, title: "/second" });
    });
  });

  it("says that an element is missing, or not unique, followed by the page as it is now", async () => {
    await withTools(async (tool) => {
      await reject(
        tool("shop_click").execute({ target: { role: "button", name: "Missing" } }),
        new RegExp(
          `^page\\.getByRole\\("button", \\{ name: "Missing", exact: true \\}\\) matches no element\\.\\n\\nThe page is now at ${site.origin}/:\\n- generic`,
        ),
      );
      await reject(
        tool("shop_click").execute({ target: { text: "Again" } }),
        // Two buttons that nothing tells apart: the page lacks what a test needs, not the agent.
        /^page\.getByText\("Again", \{ exact: true \}\) matches 2 elements, and no locator the test charter allows tells them apart: the page gives them no label of their own, no test id, and no row or dialog that holds one alone\. This is a defect of testability of the application, not of the test\. Leave out what needs one of them, and say why, naming them: the application should give each its own label or a test id\.\n\nThe page is now at/,
      );
      await reject(
        tool("shop_fill").execute({ target: { role: "button", name: "Sign in" }, value: "x" }),
        /Element is not an <input>.*\n\nThe page is now at/s,
      );
      await reject(
        tool("shop_wait_for").execute({ target: { text: "Never" }, timeoutMs: 100 }),
        /^page\.getByText\("Never", \{ exact: true \}\) matches no element\./,
      );
      await reject(
        tool("shop_wait_for").execute({ target: { text: "Banner" }, state: "hidden", timeoutMs: 100 }),
        /^page\.getByText\("Banner", \{ exact: true \}\) did not become hidden within 100 ms\./,
      );
      await reject(
        tool("shop_wait_for").execute({ urlIncludes: "/never", timeoutMs: 100 }),
        /^The address did not come to include "\/never" within 100 ms\.\n\nThe page is now at/,
      );
    });
  });

  it("gives up early on a target that matches nothing, and waits for an element that is there to be ready", async () => {
    await withTools(
      async (tool) => {
        await tool("shop_goto").execute({ url: "/late" });
        const started = Date.now();
        await reject(
          tool("shop_click").execute({ target: { role: "button", name: "Late" } }),
          /^page\.getByRole\("button", \{ name: "Late", exact: true \}\) matches no element\./,
        );
        assert.ok(Date.now() - started < ACTION_TIMEOUT_MS);
        await tool("shop_click").execute({ target: { role: "button", name: "Start" } });
        // Drawn within the short wait, then shown after it: both are acted on.
        await tool("shop_click").execute({ target: { role: "button", name: "Late" } });
        await tool("shop_click").execute({ target: { testId: "veiled" } });
        assert.match(await page(tool), /paragraph \[ref=\w+\]: Unveiled/);
      },
      { missingTimeoutMs: 500, settleTimeoutMs: 0 },
    );
  });

  it("says that an element did not become ready, and of a disabled one that it is disabled", async () => {
    await withTools(
      async (tool) => {
        await reject(
          tool("shop_click").execute({ target: { role: "button", name: "Locked" } }),
          /^page\.getByRole\("button", \{ name: "Locked", exact: true \}\) is disabled: the page does not let it be used as it is now\. Find in the page below what must be filled or chosen first; when nothing enables it, leave out what needs it, and say why\.\n\nThe page is now at/,
        );
        await tool("shop_goto").execute({ url: "/late" });
        await reject(
          tool("shop_click").execute({ target: { testId: "never" } }),
          /^page\.getByTestId\("never"\) did not become ready within 300 ms\.\n\nThe page is now at/,
        );
      },
      { actionTimeoutMs: 300 },
    );
  });

  it("gives the target of the one field that a label which matches nothing names", async () => {
    await withTools(async (tool) => {
      await tool("shop_goto").execute({ url: "/signin" });
      await reject(
        tool("shop_fill").execute({ target: { label: "Email Address" }, value: "eve@example.com" }),
        /^page\.getByLabel\("Email Address", \{ exact: true \}\) matches no element\. One textbox has this accessible name, though no label of the page is this text alone: use the target \{"role":"textbox","name":"Email Address"\}\.\n\nThe page is now at/,
      );
      // Nothing was typed in the field the label did not designate.
      assert.match(await page(tool), /textbox "Email Address" \[ref=\w+\] →/);
      await reject(
        tool("shop_fill").execute({ target: { label: "Share", within: { role: "row", name: "Lena Veldane" } }, value: "5" }),
        /matches no element\. One spinbutton has this accessible name, though no label of the page is this text alone: use the target \{"role":"spinbutton","name":"Share","within":\{"role":"row","name":"Lena Veldane"\}\}\.\n/,
      );
      // Two fields of that name, or none: no target to give.
      await reject(
        tool("shop_fill").execute({ target: { label: "Code" }, value: "x" }),
        /^page\.getByLabel\("Code", \{ exact: true \}\) matches no element\.\n/,
      );
      await reject(
        tool("shop_fill").execute({ target: { label: "Phone" }, value: "x" }),
        /^page\.getByLabel\("Phone", \{ exact: true \}\) matches no element\.\n/,
      );
    });
  });

  it("refuses a wait that names both an element and an address, or neither", async () => {
    await withTools(async (tool) => {
      const { parameters } = tool("shop_wait_for");
      const { Ajv2020 } = await import("ajv/dist/2020.js");
      const valid = new Ajv2020({ strict: false }).compile(parameters);
      assert.equal(valid({ target: { text: "x" }, urlIncludes: "/a" }), false);
      assert.equal(valid({ urlIncludes: "/a", state: "hidden" }), false);
      assert.equal(valid({}), false);
      assert.equal(valid({ target: { text: "x" }, state: "hidden" }), true);
    });
  });

  it("reports what an action threw when it is not an error, and a page it cannot read", async () => {
    const session = new BrowserSession(() => chromium.launch(), {
      actionMs: ACTION_TIMEOUT_MS,
      missingMs: MISSING_TIMEOUT_MS,
      navigationMs: NAVIGATION_TIMEOUT_MS,
      settleMs: 0,
    });
    try {
      const shop = await session.page({ applicationId: "shop", uiUrl: site.origin, origins: new Set([site.origin]) });
      await reject(
        shop.act({ text: "Card" }, () => Promise.reject("plain")),
        /^plain\n\nThe page is now at/,
      );
      await reject(
        shop.act({ text: "Card" }, async (card) => {
          await card.page().close();
          throw new Error("closed");
        }),
        /^closed\n\nThe page cannot be read now: /,
      );
      await reject(shop.waitFor({ urlIncludes: "/second" }, 100), /has been closed.*\n\nThe page cannot be read now: /);
    } finally {
      await session.close();
    }
  });
});

describe("criterion 4 — actions count against the task's action limit, snapshots and reads do not", () => {
  it("marks the tools that change the page as browser actions", () => {
    const { tools } = browserTools(applications().slice(0, 1), { environment: "local", env: ENV, screenshotsDir: screenshots });
    assert.deepEqual(
      tools.filter((t) => t.browserAction === true).map((t) => t.name),
      ["shop_goto", "shop_click", "shop_fill", "shop_select_option", "shop_check"],
    );
  });
});
