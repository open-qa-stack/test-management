import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { tracedLocatorCode, tracedSteps, type TracedAction, type TracedLocator } from "../src/index.ts";

const UI = "http://localhost:3000/";
const AT = "2026-12-05T01:00:00.000Z";
const PAGE = "page@1";

const role = (body: string, name?: string, exact?: boolean, next?: TracedLocator): TracedLocator => ({
  kind: "role",
  body,
  options: { ...(name === undefined ? {} : { name }), ...(exact === undefined ? {} : { exact }) },
  ...(next === undefined ? {} : { next }),
});
const SAVE = role("button", "Save", true);
const SAVE_CODE = 'page.getByRole("button", { name: "Save", exact: true })';

/** An action of the run on its first page, where the page is once it is done. */
const done = (method: string, more: Partial<TracedAction> = {}): TracedAction => ({ method, params: {}, at: AT, page: PAGE, url: `${UI}orders`, ...more });

/** The page of the recording, the first acted on; any other is left out. */
const FIRST = (page: string) => (page === PAGE ? { uiUrl: UI, credentials: new Map<string, string>() } : undefined);

/** The lines a run makes, each step its kind and line. */
const lines = (actions: readonly TracedAction[]) => tracedSteps(actions, FIRST).map((step) => `${step.kind} ${step.code}`);

describe("the locator of a recording a traced one makes", () => {
  it("finds an element by its role and name, label, test id or text, the label and the text whole", () => {
    assert.equal(tracedLocatorCode(SAVE), SAVE_CODE);
    assert.equal(tracedLocatorCode(role("button", "Save", false)), 'page.getByRole("button", { name: "Save" })');
    assert.equal(tracedLocatorCode(role("link")), 'page.getByRole("link")');
    assert.equal(tracedLocatorCode({ kind: "label", body: "City", options: { exact: false } }), 'page.getByLabel("City", { exact: true })');
    assert.equal(tracedLocatorCode({ kind: "test-id", body: "pay", options: {} }), 'page.getByTestId("pay")');
    assert.equal(tracedLocatorCode({ kind: "placeholder", body: "Date of Birth", options: {} }), 'page.getByPlaceholder("Date of Birth", { exact: true })');
    assert.equal(tracedLocatorCode({ kind: "text", body: 'Say "hi"', options: {} }), 'page.getByText("Say \\"hi\\"", { exact: true })');
  });

  it("finds it inside a part of the page by its role, with or without a name", () => {
    assert.equal(tracedLocatorCode(role("row", "Lyon", false, SAVE)), `page.getByRole("row", { name: "Lyon" }).${SAVE_CODE.slice("page.".length)}`);
    assert.equal(tracedLocatorCode(role("dialog", undefined, undefined, SAVE)), `page.getByRole("dialog").${SAVE_CODE.slice("page.".length)}`);
  });

  it("narrows the element and the part it is looked in to the first, the last, the nth, or those that hold a text", () => {
    const part = (kind: string, body: unknown = "", options: TracedLocator["options"] = {}, next?: TracedLocator): TracedLocator => ({
      kind,
      body: body as string,
      options,
      ...(next === undefined ? {} : { next }),
    });
    assert.equal(
      tracedLocatorCode(
        role("row", undefined, undefined, part("has-text", "Lyon", { exact: false }, part("nth", "1", {}, role("button", "Pay", true, part("first"))))),
      ),
      'page.getByRole("row").filter({ hasText: "Lyon" }).nth(1).getByRole("button", { name: "Pay", exact: true }).first()',
    );
    assert.equal(tracedLocatorCode({ kind: "label", body: "City", options: {}, next: part("last") }), 'page.getByLabel("City", { exact: true }).last()');
    // A text matched in its case, or a position that is none, is no filter a recording writes.
    for (const filter of [part("has-text", "Lyon", { exact: true }), part("has-not-text", "Lyon", { exact: true }), part("nth", "-2")])
      assert.equal(tracedLocatorCode(role("row", undefined, undefined, filter)), undefined);
  });

  it("narrows them to those that hold a text or a pattern or not, an element or not, and to those visible or not", () => {
    const LYON = { pattern: "ly\\/on", flags: "i" };
    const row = (...filters: TracedLocator[]) =>
      tracedLocatorCode(
        role(
          "row",
          undefined,
          undefined,
          filters.reduceRight<TracedLocator | undefined>((next, filter) => ({ ...filter, ...(next === undefined ? {} : { next }) }), undefined),
        ),
      );
    assert.equal(
      row(
        { kind: "has-text", body: LYON, options: {} },
        { kind: "has-not-text", body: "Paris", options: { exact: false } },
        { kind: "visible", body: "", options: {} },
      ),
      'page.getByRole("row").filter({ hasText: /ly\\/on/i }).filter({ hasNotText: "Paris" }).filter({ visible: true })',
    );
    assert.equal(row({ kind: "filter-visible", body: "false", options: {} }), 'page.getByRole("row").filter({ visible: false })');
    const held = JSON.stringify(role("button", "Pay", false, { kind: "first", body: "", options: {} }));
    assert.equal(
      row({ kind: "has", body: held, options: {} }, { kind: "hasNot", body: JSON.stringify({ kind: "default", body: ".sold", options: {} }), options: {} }),
      'page.getByRole("row").filter({ has: page.getByRole("button", { name: "Pay" }).first() }).filter({ hasNot: page.locator(".sold") })',
    );
    // An element held is one part, which holds no element in turn.
    assert.equal(row({ kind: "has", body: JSON.stringify(role("row", undefined, undefined, SAVE)), options: {} }), undefined);
    assert.equal(
      row({ kind: "has", body: JSON.stringify(role("cell", undefined, undefined, { kind: "has", body: held, options: {} })), options: {} }),
      undefined,
    );
    assert.equal(row({ kind: "has", body: JSON.stringify({ kind: "default", body: "//td", options: {} }), options: {} }), undefined);
  });

  it("finds an element by a CSS selector, alone or inside a part of the page", () => {
    assert.equal(tracedLocatorCode({ kind: "default", body: 'a[href="/"]', options: {} }), 'page.locator("a[href=\\"/\\"]")');
    assert.equal(
      tracedLocatorCode(role("row", "Lyon", false, { kind: "default", body: ".x", options: {} })),
      'page.getByRole("row", { name: "Lyon" }).locator(".x")',
    );
  });

  it("gives none for a locator a recording does not write", () => {
    // A selector of another engine, or a part Playwright writes as a selector.
    for (const body of ["//div", "xpath=//div", "..", "(//div)[2]", "text=Pay", 'internal:has-text="Lyon"s', "div >> span"])
      assert.equal(tracedLocatorCode({ kind: "default", body, options: {} }), undefined);
    // A name or a text found by a pattern.
    assert.equal(tracedLocatorCode({ kind: "role", body: "button", options: { name: { pattern: "pa", flags: "" } } }), undefined);
    assert.equal(tracedLocatorCode({ kind: "text", body: { pattern: "total", flags: "" }, options: {} }), undefined);
    assert.equal(tracedLocatorCode({ kind: "alt", body: "Logo", options: {} }), undefined);
    assert.equal(tracedLocatorCode({ kind: "default", body: ".x", options: {}, next: SAVE }), undefined);
    assert.equal(tracedLocatorCode(role("row", "Lyon", false, role("cell", "A", false, SAVE))), undefined);
  });
});

describe("the steps of a recording a traced run makes", () => {
  it("open the first page, then do what the run did on it, the line of each written as a recording writes it", () => {
    const run = [
      done("goto", { url: `${UI}orders` }),
      done("click", { locator: SAVE }),
      done("dblclick"),
      done("fill", { locator: { kind: "label", body: "City", options: {} }, params: { value: "Lyon" } }),
      done("selectOption", { locator: SAVE, params: { options: [{ valueOrLabel: "car" }] } }),
      done("selectOption", { locator: SAVE, params: { options: [{ value: "van" }] } }),
      done("selectOption", { locator: SAVE, params: { options: [{ label: "Bus" }] } }),
      done("press", { params: { key: "Enter" } }),
      done("goto", { url: `${UI}cart` }),
      done("goBack"),
      done("goForward"),
      done("reload"),
    ];
    assert.deepEqual(lines(run), [
      'open await page.goto("/orders");',
      `click await ${SAVE_CODE}.click();`,
      "click // no locator tells the element apart: give it a label, a role and name, or a test id.",
      'fill await page.getByLabel("City", { exact: true }).fill("Lyon");',
      `select await ${SAVE_CODE}.selectOption("car");`,
      `select await ${SAVE_CODE}.selectOption("van");`,
      `select await ${SAVE_CODE}.selectOption("Bus");`,
      'press await page.keyboard.press("Enter");',
      'goto await page.goto("/cart");',
      "back await page.goBack();",
      "forward await page.goForward();",
      "reload await page.reload();",
    ]);
    const [first] = tracedSteps(run, FIRST);
    assert.deepEqual(first, {
      number: 1,
      at: AT,
      page: { url: `${UI}orders`, title: "" },
      kind: "open",
      value: "/orders",
      code: 'await page.goto("/orders");',
    });
  });

  it("expect what the run expected visible or hidden, to hold a text or a value, to contain a text, to find so many elements, or not to", () => {
    const expected = (expression: string, more: Record<string, unknown> = {}) => done("expect", { locator: SAVE, params: { expression, ...more } });
    assert.deepEqual(
      lines([
        expected("to.be.visible"),
        expected("to.have.text", { expectedText: [{ string: "Save" }] }),
        expected("to.have.value", { expectedText: [{ string: "12" }] }),
        expected("to.have.text", { expectedText: [{ string: "Sa", matchSubstring: true }] }),
        expected("to.have.count", { expectedNumber: 2 }),
        expected("to.be.hidden"),
        expected("to.be.visible", { isNot: true }),
        expected("to.be.hidden", { isNot: true }),
        expected("to.have.text", { expectedText: [{ string: "Saved" }], isNot: true }),
        expected("to.have.count", { expectedNumber: 0, isNot: true }),
        done("expect", { params: { expression: "to.be.visible" } }),
      ]),
      [
        `expect await expect(${SAVE_CODE}).toBeVisible();`,
        `expect await expect(${SAVE_CODE}).toHaveText("Save");`,
        `expect await expect(${SAVE_CODE}).toHaveValue("12");`,
        `expect await expect(${SAVE_CODE}).toContainText("Sa");`,
        `expect await expect(${SAVE_CODE}).toHaveCount(2);`,
        `expect await expect(${SAVE_CODE}).toBeHidden();`,
        `expect await expect(${SAVE_CODE}).toBeHidden();`,
        `expect await expect(${SAVE_CODE}).toBeVisible();`,
        `expect await expect(${SAVE_CODE}).not.toHaveText("Saved");`,
        `expect await expect(${SAVE_CODE}).not.toHaveCount(0);`,
        "expect // no locator tells the element apart: give it a label, a role and name, or a test id.",
      ],
    );
  });

  it("expect a text whatever its case, and a text or a value by a pattern, which ignores the case by its flag", () => {
    const expected = (expression: string, text: Record<string, unknown>) => done("expect", { locator: SAVE, params: { expression, expectedText: [text] } });
    assert.deepEqual(
      lines([
        expected("to.have.text", { string: "save", ignoreCase: true }),
        expected("to.have.text", { string: "sa", matchSubstring: true, ignoreCase: true }),
        expected("to.have.text", { regexSource: "^Sa\\/ve$", regexFlags: "m" }),
        expected("to.have.text", { regexSource: "av", matchSubstring: true, ignoreCase: true }),
        expected("to.have.text", { regexSource: "av", regexFlags: "i", ignoreCase: true }),
        expected("to.have.value", { regexSource: "^1+$" }),
      ]),
      [
        `expect await expect(${SAVE_CODE}).toHaveText("save", { ignoreCase: true });`,
        `expect await expect(${SAVE_CODE}).toContainText("sa", { ignoreCase: true });`,
        `expect await expect(${SAVE_CODE}).toHaveText(/^Sa\\/ve$/m);`,
        `expect await expect(${SAVE_CODE}).toContainText(/av/i);`,
        `expect await expect(${SAVE_CODE}).toHaveText(/av/i);`,
        `expect await expect(${SAVE_CODE}).toHaveValue(/^1+$/);`,
      ],
    );
  });

  it("keep no value of a field whose label or name says a secret, nor of a value that is no text", () => {
    const password = done("fill", { locator: { kind: "label", body: "Password", options: {} }, params: { value: "p@ss" } });
    const token = done("fill", { locator: role("textbox", "API token"), params: { value: "t0k" } });
    const none = done("fill", { params: {} });
    const steps = tracedSteps([password, token, none], FIRST);
    assert.ok(steps.every((step) => step.kind === "fill" && step.value === undefined));
    assert.equal(steps[0]!.code, "// A password was typed: the recording keeps none, a test reads it from a variable.");
    assert.ok(!JSON.stringify(steps).includes("p@ss") && !JSON.stringify(steps).includes("t0k"));
    // A value given to a field no locator tells apart, or to one named by its role alone, is no secret.
    assert.deepEqual(
      tracedSteps([done("fill", { params: { value: "Lyon" } }), done("fill", { locator: role("textbox"), params: { value: "Paris" } })], FIRST).map(
        (step) => step.value,
      ),
      ["Lyon", "Paris"],
    );
  });

  it("type a credential of a test account from its variable, whatever the field says", () => {
    const credentials = new Map([
      ["alice@lakeside.test", "LAKESIDE_ALICE_USERNAME"],
      ["s3cr3t", "LAKESIDE_ALICE_PASSWORD"],
    ]);
    const steps = tracedSteps(
      [
        done("fill", { locator: { kind: "label", body: "Email", options: {} }, params: { value: "alice@lakeside.test" } }),
        done("fill", { locator: { kind: "label", body: "Code", options: {} }, params: { value: "s3cr3t" } }),
        done("fill", { locator: { kind: "label", body: "City", options: {} }, params: { value: "Lyon" } }),
      ],
      () => ({ uiUrl: UI, credentials }),
    );
    assert.deepEqual(
      steps.map((step) => step.code),
      [
        'await page.getByLabel("Email", { exact: true }).fill(process.env.LAKESIDE_ALICE_USERNAME!);',
        'await page.getByLabel("Code", { exact: true }).fill(process.env.LAKESIDE_ALICE_PASSWORD!);',
        'await page.getByLabel("City", { exact: true }).fill("Lyon");',
      ],
    );
    assert.ok(!JSON.stringify(steps).includes("alice@lakeside.test") && !JSON.stringify(steps).includes("s3cr3t"));
  });

  it("keep what the run did on a page of another application as steps on its tab, opened from its base URL", () => {
    const DESK = "http://localhost:3001/";
    const tabs = (page: string) =>
      page === PAGE
        ? { uiUrl: UI, credentials: new Map<string, string>() }
        : page === "page@2"
          ? { application: "customer-desk", uiUrl: DESK, credentials: new Map([["agent@desk", "DESK_USER"]]) }
          : undefined;
    const steps = tracedSteps(
      [
        done("goto", { url: `${UI}orders` }),
        done("goto", { page: "page@2", url: `${DESK}desk?view=all` }),
        done("fill", { page: "page@2", url: `${DESK}desk`, locator: { kind: "label", body: "Email", options: {} }, params: { value: "agent@desk" } }),
        done("expect", { page: "page@2", url: `${DESK}desk`, locator: SAVE, params: { expression: "to.be.visible" } }),
        done("goBack", { page: "page@2", url: "https://elsewhere.test/" }),
        done("goto", { page: "page@2", url: "https://elsewhere.test/" }),
        done("click", { page: "page@3", locator: SAVE }),
        done("click", { locator: SAVE }),
      ],
      tabs,
    );
    assert.deepEqual(
      steps.map(({ application, locator, code }) => [application, locator, code]),
      [
        [undefined, undefined, 'await page.goto("/orders");'],
        ["customer-desk", undefined, 'await customerDeskPage.goto(new URL("/desk?view=all", process.env.OQAS_BASE_URL_CUSTOMER_DESK).href);'],
        [
          "customer-desk",
          'customerDeskPage.getByLabel("Email", { exact: true })',
          'await customerDeskPage.getByLabel("Email", { exact: true }).fill(process.env.DESK_USER!);',
        ],
        ["customer-desk", SAVE_CODE.replace("page.", "customerDeskPage."), `await expect(${SAVE_CODE.replace("page.", "customerDeskPage.")}).toBeVisible();`],
        ["customer-desk", undefined, "await customerDeskPage.goBack();"],
        ["customer-desk", undefined, 'await customerDeskPage.goto("https://elsewhere.test/");'],
        [undefined, SAVE_CODE, `await ${SAVE_CODE}.click();`],
      ],
    );
  });

  it("leave out what a recording does not keep, and what the run did on another page", () => {
    assert.deepEqual(
      lines([
        done("click", { locator: SAVE }),
        done("expect", { locator: SAVE, params: { expression: "to.have.count" } }),
        done("expect", { locator: SAVE, params: { expression: "to.be.checked" } }),
        done("expect", { locator: SAVE, params: { expression: "to.have.text" } }),
        done("expect", { locator: SAVE, params: { expression: "to.have.text", expectedText: "Save" } }),
        done("expect", { locator: SAVE, params: { expression: "to.have.value", expectedText: [{ regexSource: 1 }] } }),
        done("expect", { locator: SAVE, params: { expression: "to.have.value", expectedText: [{ regexSource: "1+", regexFlags: 1 }] } }),
        done("selectOption", { locator: SAVE, params: {} }),
        done("selectOption", { locator: SAVE, params: { options: [{ index: 2 }] } }),
        done("press", { params: { key: "F13" } }),
        done("screenshot"),
        done("click", { locator: SAVE, page: "page@2" }),
      ]),
      [`click await ${SAVE_CODE}.click();`],
    );
    assert.deepEqual(tracedSteps([], FIRST), []);
  });
});
