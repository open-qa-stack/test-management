import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { BrowsingRefusedError } from "@open-qa-stack/domain";
import { closedPort, testSite, type TestSite } from "@open-qa-stack/testing";
import { readRole } from "../src/browser/element-role.ts";
import { focusedElement, heldValue, recordAgain, recordedNode, shownValue } from "../src/browser/page-scripts.ts";
import { SharedPage, SharedPages } from "../src/index.ts";

const site: TestSite = await testSite({
  "/": `<h1>Quotes</h1>
<label for="city">City</label><input id="city">
<input type="password" aria-label="Password">
<select aria-label="Kind"><option value="home">Home</option><option value="car">Car</option></select>
<button onclick="out.textContent = 'Asked for ' + city.value">Ask</button>
<p id="out"></p>
<div onclick="void 0">Plain</div><div onclick="void 0">Plain</div>
<textarea></textarea><textarea></textarea>
<button disabled>Locked</button>
<a href="/second">Second</a>
<div style="height: 3000px"></div>`,
  "/second": "<h2>Second page</h2>",
});
const down = await closedPort();

let browser: Browser;
let page: SharedPage;
let events: { event: { type?: number; data?: { node?: unknown } }; generation: number }[];
const workspace = mkdtempSync(join(tmpdir(), "oqas-shared-page-"));

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
  await site.close();
  rmSync(workspace, { recursive: true, force: true });
});
beforeEach(async () => {
  events = [];
  page = await SharedPage.open(browser, `${site.origin}/`, (event, generation) => events.push({ event: event as never, generation }), 2000);
  await settled();
});

/** Waits for the page to record what it shows. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

/** The node rrweb gave the first element of the tag and the attribute given, in the last document whole it recorded. */
function nodeOf(tag: string, attribute?: [string, string]): { generation: number; node: number } {
  const full = events.findLast(({ event }) => event.type === 2)!;
  let found: number | undefined;
  const walk = (node: { tagName?: string; id?: number; attributes?: Record<string, unknown>; childNodes?: unknown[] }) => {
    if (found === undefined && node.tagName === tag && (attribute === undefined || node.attributes?.[attribute[0]] === attribute[1])) found = node.id;
    for (const child of node.childNodes ?? []) walk(child as typeof node);
  };
  walk(full.event.data!.node as never);
  return { generation: full.generation, node: found! };
}

describe("a page a person drives from the console", () => {
  it("is recorded from its first document, in generations, and tells where it is", async () => {
    assert.equal(events[0]?.generation, 1);
    assert.ok(events.some(({ event }) => event.type === 2));
    assert.deepEqual(await page.where(), { url: `${site.origin}/`, title: "/" });
    assert.equal((events.find(({ event }) => event.type === 4)!.event.data as { href?: string }).href, `${site.origin}/`);
    await page.resync();
    await settled();
    assert.equal(events.at(-1)?.generation, 2);
    await page.close();
  });

  it("clicks an element it designates by its node, and tells the locator a test writes for it", async () => {
    const { generation, node } = nodeOf("button");
    await page.type("x");
    const done = await page.click(generation, node);
    assert.deepEqual(done, { page: { url: `${site.origin}/`, title: "/" }, locator: 'page.getByRole("button", { name: "Ask", exact: true })' });
    const plain = nodeOf("div");
    assert.deepEqual(await page.click(plain.generation, plain.node), { page: { url: `${site.origin}/`, title: "/" } });
    await page.close();
  });

  it("designates an element by its node without acting on it, telling how a test finds it, when a locator tells it apart, and tells what the page shows", async () => {
    const ask = nodeOf("button");
    assert.deepEqual(await page.designate(ask.generation, ask.node), {
      page: { url: `${site.origin}/`, title: "/" },
      element: { role: "button", name: "Ask" },
      code: 'page.getByRole("button", { name: "Ask", exact: true })',
    });
    const plain = nodeOf("div");
    assert.deepEqual(await page.designate(plain.generation, plain.node), { page: { url: `${site.origin}/`, title: "/" } });
    assert.match(await page.snapshot(), /- button "Ask" \[ref=e\d+\] .*→ page\.getByRole\("button", \{ name: "Ask", exact: true \}\)/);
    // Its screenshot is a PNG image.
    assert.equal(
      Buffer.from(await page.capture())
        .subarray(1, 4)
        .toString("ascii"),
      "PNG",
    );
    await page.close();
  });

  it("reads what an element shows, which a recording expects: the value of a field but a password, its text, or nothing", async () => {
    const city = nodeOf("input", ["id", "city"]);
    await page.fill(city.generation, city.node, "Lyon");
    const where = { url: `${site.origin}/`, title: "/" };
    assert.deepEqual(await page.expectation(city.generation, city.node), {
      page: where,
      locator: 'page.getByRole("textbox", { name: "City", exact: true })',
      shown: { value: "Lyon" },
    });
    const ask = nodeOf("button");
    assert.deepEqual((await page.expectation(ask.generation, ask.node)).shown, { text: "Ask" });
    const password = nodeOf("input", ["type", "password"]);
    assert.equal((await page.expectation(password.generation, password.node)).shown, undefined);
    const out = nodeOf("p", ["id", "out"]);
    assert.deepEqual(await page.expectation(out.generation, out.node), { page: where, shown: undefined });
    await page.close();
  });

  it("fills, selects, types where the focus is, but shows no password, and presses keys", async () => {
    const city = nodeOf("input", ["id", "city"]);
    assert.equal((await page.fill(city.generation, city.node, "Ly")).locator, 'page.getByRole("textbox", { name: "City", exact: true })');
    await page.click(city.generation, city.node);
    await page.press("End");
    assert.deepEqual(await page.type("on"), {
      page: { url: `${site.origin}/`, title: "/" },
      locator: 'page.getByRole("textbox", { name: "City", exact: true })',
      value: "Lyon",
    });
    const password = nodeOf("input", ["type", "password"]);
    await page.click(password.generation, password.node);
    assert.deepEqual(await page.type("secret"), { page: { url: `${site.origin}/`, title: "/" }, locator: 'page.getByLabel("Password", { exact: true })' });
    const note = nodeOf("textarea");
    await page.click(note.generation, note.node);
    assert.deepEqual(await page.type("free"), { page: { url: `${site.origin}/`, title: "/" }, value: "free" });
    const kind = nodeOf("select");
    assert.equal((await page.select(kind.generation, kind.node, "car")).locator, 'page.getByRole("combobox", { name: "Kind", exact: true })');
    await page.press("Tab");
    const body = nodeOf("body");
    await page.click(body.generation, body.node);
    assert.deepEqual(await page.type("z"), { page: { url: `${site.origin}/`, title: "/" } });
    await page.scroll(0, 400);
    await page.close();
  });

  it("refuses a node of a generation past, one no longer on the page, and a gesture the page does not allow", async () => {
    const ask = nodeOf("button");
    await page.resync();
    await settled();
    await assert.rejects(
      page.click(ask.generation, ask.node),
      (error) => error instanceof BrowsingRefusedError && /The page changed since/.test(error.message),
    );
    const now = nodeOf("button");
    await assert.rejects(page.click(now.generation, 99_999), /That element is no longer on the page/);
    const locked = nodeOf("button", ["disabled", ""]);
    await assert.rejects(page.click(locked.generation, locked.node), /The gesture could not be done: /);
    // A gesture refused does not stop the next one.
    assert.equal((await page.click(now.generation, now.node)).locator, 'page.getByRole("button", { name: "Ask", exact: true })');
    await page.close();
  });

  it("opens an address, goes back, forward and again, and refuses what is no address of a page", async () => {
    assert.deepEqual((await page.goto("/second")).page, { url: `${site.origin}/second`, title: "/second" });
    assert.equal((await page.history("back")).page.url, `${site.origin}/`);
    assert.equal((await page.history("forward")).page.url, `${site.origin}/second`);
    assert.equal((await page.history("reload")).page.title, "/second");
    await assert.rejects(page.goto("mailto:someone@example.com"), /is no address of a page/);
    await assert.rejects(page.goto("http://["), /is no address of a page/);
    await assert.rejects(page.goto(`http://127.0.0.1:${down}/`), /The page did not load: /);
    await page.close();
  });

  it("replays the steps of a recording by their locators, the values read as given, and says why one cannot be done", async () => {
    const valueOf = (given: { value: string } | { variable: string }) => ("value" in given ? given.value : `<${given.variable}>`);
    await page.replay({ kind: "fill", element: { label: "City" }, value: { variable: "CITY" } }, valueOf);
    await page.replay({ kind: "click", element: { role: "button", name: "Ask" } }, valueOf);
    assert.equal(await page.snapshot().then((tree) => tree.includes("Asked for <CITY>")), true);
    await page.replay({ kind: "select", element: { label: "Kind" }, value: "car" }, valueOf);
    await page.replay({ kind: "click", element: { label: "City" } }, valueOf);
    await page.replay({ kind: "press", key: "End" }, valueOf);
    await page.replay({ kind: "type", text: { value: "!" } }, valueOf);
    assert.equal(await page.snapshot().then((tree) => tree.includes("<CITY>!")), true);
    // What a step expects an element to show is checked: its value, its text whole or in part, or that it is visible.
    await page.replay({ kind: "expect", element: { label: "City" }, shows: { value: "<CITY>!" } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: "Ask" } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { contains: "As" } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" } }, valueOf);
    await assert.rejects(
      page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: "Asked" } }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === 'The element shows "Ask", where the recording expects "Asked".',
    );
    // An element and the part it is looked in are narrowed as the locator of the step says.
    await page.replay({ kind: "click", element: { text: "Plain", filters: [{ last: true }] } }, valueOf);
    await page.replay({ kind: "expect", element: { text: "Plain", filters: [{ first: true }, { nth: 0 }] } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", filters: [{ hasText: "ask" }] }, shows: { count: 1 } }, valueOf);
    await page.replay(
      { kind: "expect", element: { role: "option", name: "Car", within: { role: "combobox", filters: [{ first: true }] } }, shows: { count: 1 } },
      valueOf,
    );
    // By a CSS selector, a pattern held or not, an element held or not, and whether it is visible.
    await page.replay({ kind: "expect", element: { css: "button", filters: [{ hasText: { pattern: "^as", flags: "i" } }] }, shows: { count: 1 } }, valueOf);
    await page.replay(
      { kind: "expect", element: { role: "button", filters: [{ hasNotText: "Ask" }, { hasNotText: { pattern: "ock", flags: "" } }] }, shows: { count: 0 } },
      valueOf,
    );
    await page.replay(
      {
        kind: "expect",
        element: { css: "select", filters: [{ has: { role: "option", name: "Car", filters: [{ last: true }] } }, { hasNot: { css: "optgroup" } }] },
        shows: { count: 1 },
      },
      valueOf,
    );
    await page.replay({ kind: "expect", element: { text: "Plain", filters: [{ visible: true }] }, shows: { count: 2 } }, valueOf);
    await page.replay({ kind: "expect", element: { css: "div", filters: [{ visible: false }] }, shows: { count: 0 } }, valueOf);
    // A text whatever its case, and a pattern found anywhere in what the element shows.
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: "ASK", ignoreCase: true } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { contains: "sk", ignoreCase: true } }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: { pattern: "^a", flags: "i" } } }, valueOf);
    await page.replay({ kind: "expect", element: { label: "City" }, shows: { value: { pattern: "!$", flags: "" } } }, valueOf);
    await assert.rejects(
      page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: "asked", ignoreCase: true } }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === 'The element shows "Ask", where the recording expects "asked" whatever its case.',
    );
    await assert.rejects(
      page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: { pattern: "k$", flags: "" } }, not: true }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === 'The element shows "Ask", where the recording expects anything but /k$/.',
    );
    // Or that it does not: an element hidden, a text it does not show, so many elements or any other number.
    const PLAIN = { text: "Plain" };
    await page.replay({ kind: "expect", element: { text: "Nowhere" }, not: true }, valueOf);
    await page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { text: "Asked" }, not: true }, valueOf);
    await assert.rejects(
      page.replay({ kind: "expect", element: { role: "button", name: "Ask" }, shows: { contains: "As" }, not: true }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === 'The element shows "Ask", where the recording expects anything but "As".',
    );
    await page.replay({ kind: "expect", element: PLAIN, shows: { count: 2 } }, valueOf);
    await page.replay({ kind: "expect", element: { text: "Nowhere" }, shows: { count: 0 } }, valueOf);
    await page.replay({ kind: "expect", element: PLAIN, shows: { count: 3 }, not: true }, valueOf);
    await assert.rejects(
      page.replay({ kind: "expect", element: PLAIN, shows: { count: 1 } }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === "The page shows 2 of the element, where the recording expects 1.",
    );
    await assert.rejects(
      page.replay({ kind: "expect", element: PLAIN, shows: { count: 2 }, not: true }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message === "The page shows 2 of the element, where the recording expects any other number.",
    );
    assert.equal((await page.replay({ kind: "goto", url: "/second" }, valueOf)).url, `${site.origin}/second`);
    assert.equal((await page.replay({ kind: "back" }, valueOf)).url, `${site.origin}/`);
    await assert.rejects(page.replay({ kind: "goto", url: "mailto:someone@example.com" }, valueOf), /is no address of a page/);
    await assert.rejects(
      page.replay({ kind: "click", element: { role: "button", name: "Gone" } }, valueOf),
      (error) => error instanceof BrowsingRefusedError && error.message.startsWith("The step could not be replayed: "),
    );
    const unset = () => {
      throw new BrowsingRefusedError("The variable CITY is not set.");
    };
    await assert.rejects(page.replay({ kind: "type", text: { variable: "CITY" } }, unset), { message: "The variable CITY is not set." });
    await page.close();
  });

  it("replays the steps of another application on its tab, in the same context, which the person following the page is not shown", async () => {
    const valueOf = (given: { value: string } | { variable: string }) => ("value" in given ? given.value : "");
    const tab = `${site.origin}/second`;
    const told = events.length;
    // The tab opens the first time a step is done there, at an address of its user interface.
    assert.equal((await page.replay({ kind: "goto", url: "/second" }, valueOf, tab)).url, `${site.origin}/second`);
    await page.replay({ kind: "expect", element: { role: "heading", name: "Second page" } }, valueOf, tab);
    assert.equal((await page.replay({ kind: "reload" }, valueOf, tab)).url, `${site.origin}/second`);
    await assert.rejects(
      page.replay({ kind: "click", element: { role: "button", name: "Ask" } }, valueOf, tab),
      (error) => error instanceof BrowsingRefusedError && /The step could not be replayed/.test(error.message),
    );
    await settled();
    assert.equal(events.length, told);
    assert.equal((await page.where()).url, `${site.origin}/`);
    // Closed, the tabs open again blank.
    await page.closeTabs();
    assert.equal((await page.replay({ kind: "expect", element: { role: "heading", name: "Quotes" } }, valueOf)).url, `${site.origin}/`);
    assert.equal((await page.replay({ kind: "reload" }, valueOf, tab)).url, "about:blank");
    await page.closeTabs();
  });

  it("keeps the Playwright trace between its start and its stop", async () => {
    const path = join(workspace, "trace.zip");
    await page.startTrace();
    await page.goto("/second");
    await page.stopTrace(path);
    assert.ok(existsSync(path));
    await page.close();
    await page.close();
  });

  it("is refused when the user interface does not load", async () => {
    await page.close();
    await assert.rejects(
      SharedPage.open(browser, `http://127.0.0.1:${down}/`, () => undefined, 2000),
      (error) => error instanceof BrowsingRefusedError && /cannot be loaded: .* Check that the application runs/.test(error.message),
    );
  });
});

describe("the browser that holds the pages of an instance", () => {
  it("starts with the first page, tries again after a start that failed, and starts again once closed", async () => {
    let starts = 0;
    const pages = new SharedPages(() => (++starts === 1 ? Promise.reject(new Error("no display")) : chromium.launch()));
    await assert.rejects(
      pages.open(`${site.origin}/`, () => undefined, 2000),
      /no display/,
    );
    assert.deepEqual((await (await pages.open(`${site.origin}/`, () => undefined, 2000)).where()).title, "/");
    await pages.open(`${site.origin}/second`, () => undefined, 2000);
    assert.equal(starts, 2);
    await pages.close();
    await pages.close();
    assert.equal((await (await pages.open(`${site.origin}/second`, () => undefined, 2000)).where()).title, "/second");
    assert.equal(starts, 3);
    await pages.close();
    // By default, the browser is Chromium.
    const chromiumPages = new SharedPages();
    await chromiumPages.open(`${site.origin}/`, () => undefined, 2000);
    await chromiumPages.close();
  });
});

describe("the role an element's markup gives it", () => {
  const element = (tag: string, attributes: Record<string, string> = {}, text = "", labels?: string[]) => ({
    tagName: tag.toUpperCase(),
    getAttribute: (name: string) => attributes[name] ?? null,
    hasAttribute: (name: string) => name in attributes,
    textContent: text,
    ...(labels === undefined ? {} : { labels: labels.map((label) => ({ textContent: label })) }),
  });

  it("is its own, else the one its tag implies, with its label, else its text", () => {
    assert.deepEqual(readRole(element("div", { role: "tab  extra", "aria-label": " Prices " })), { role: "tab", name: "Prices" });
    assert.deepEqual(readRole(element("input", { type: "submit", value: "Send" })), { role: "button", name: "Send" });
    assert.deepEqual(readRole(element("input", {}, "", [" Email "])), { role: "textbox", name: "Email" });
    assert.deepEqual(readRole(element("input", { type: "number" })), { role: "spinbutton", name: "" });
    assert.deepEqual(readRole(element("img", { alt: "Logo" })), { role: "img", name: "Logo" });
    assert.deepEqual(readRole(element("a", { href: "/x" }, " Go  on ")), { role: "link", name: "Go on" });
    assert.deepEqual(readRole(element("select", { multiple: "" })), { role: "listbox", name: "" });
    assert.deepEqual(readRole(element("h3", {}, "Title")), { role: "heading", name: "Title" });
  });

  it("is none for an element whose markup implies none", () => {
    for (const none of [
      element("div"),
      element("a"),
      element("img"),
      element("input", { type: "hidden" }),
      element("input", { type: "password" }),
      element("span", { role: " " }),
    ])
      assert.equal(readRole(none), null);
  });
});

describe("what runs in the page a person drives", () => {
  it("reads the node of an identifier, records again, and gives the element with the focus and what a field holds", () => {
    const window = globalThis as unknown as Record<string, unknown>;
    const taken: string[] = [];
    window["rrwebRecord"] = { record: { takeFullSnapshot: () => taken.push("whole"), mirror: { getNode: (id: number) => (id === 3 ? "node 3" : null) } } };
    window["document"] = { activeElement: "body" };
    try {
      assert.equal(recordedNode(3), "node 3");
      assert.equal(recordedNode(4), null);
      recordAgain();
      assert.deepEqual(taken, ["whole"]);
      assert.equal(focusedElement(), "body");
    } finally {
      delete window["rrwebRecord"];
      delete window["document"];
    }
    assert.equal(heldValue({ value: "Lyon" }), "Lyon");
    assert.equal(heldValue({ type: "password", value: "secret" }), null);
    assert.equal(heldValue({ textContent: "Ask" }), undefined);
    assert.deepEqual(
      [
        shownValue({ tagName: "SELECT", value: "car" }),
        shownValue({ tagName: "INPUT", type: "password", value: "x" }),
        shownValue({ tagName: "BUTTON", value: "" }),
        shownValue({ tagName: "TEXTAREA" }),
      ],
      ["car", null, null, null],
    );
  });
});
