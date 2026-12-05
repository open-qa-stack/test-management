import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { MAX_EXPECTED_TEXT, stepOf, type StepAction } from "../src/index.ts";

const UI = "http://localhost:3000/app/";
const PAGE = { url: "http://localhost:3000/app/quote", title: "Quote" };
const AT = "2026-12-05T01:00:00.000Z";
const ASK = 'page.getByRole("button", { name: "Ask", exact: true })';
const code = (action: StepAction) => stepOf(action, PAGE, AT, UI).code;

describe("the step a gesture makes", () => {
  it("tells where, when, what it acted on and what it gave", () => {
    assert.deepEqual(stepOf({ kind: "select", locator: ASK, value: "car" }, PAGE, AT, UI), {
      at: AT,
      page: PAGE,
      kind: "select",
      value: "car",
      locator: ASK,
      code: `await ${ASK}.selectOption("car");`,
    });
  });

  it("writes the line of a test that does the same", () => {
    assert.equal(code({ kind: "open", url: "http://localhost:3000/app/quote?k=1#top" }), 'await page.goto("/app/quote?k=1#top");');
    assert.equal(code({ kind: "goto", url: "https://elsewhere.example/x" }), 'await page.goto("https://elsewhere.example/x");');
    assert.equal(code({ kind: "click", locator: ASK }), `await ${ASK}.click();`);
    assert.equal(code({ kind: "credential", locator: ASK, variable: "SHOP_PASSWORD" }), `await ${ASK}.fill(process.env.SHOP_PASSWORD!);`);
    assert.equal(code({ kind: "fill", locator: ASK, value: 'Ly"on' }), `await ${ASK}.fill("Ly\\"on");`);
    assert.equal(code({ kind: "type", text: "abc" }), 'await page.keyboard.type("abc");');
    assert.equal(code({ kind: "press", key: "Enter" }), 'await page.keyboard.press("Enter");');
    assert.equal(code({ kind: "back" }), "await page.goBack();");
    assert.equal(code({ kind: "forward" }), "await page.goForward();");
    assert.equal(code({ kind: "reload" }), "await page.reload();");
  });

  it("keeps no password typed, and acts on no element no locator tells apart", () => {
    const password = stepOf({ kind: "fill", locator: ASK }, PAGE, AT, UI);
    assert.equal("value" in password, false);
    assert.match(password.code, /^\/\/ A password was typed: the recording keeps none/);
    assert.equal(password.locator, ASK);
    assert.equal("locator" in stepOf({ kind: "fill" }, PAGE, AT, UI), false);
    assert.match(code({ kind: "click" }), /^\/\/ no locator tells the element apart/);
    assert.equal("locator" in stepOf({ kind: "click" }, PAGE, AT, UI), false);
  });

  it("expects the value of a field, the text of an element, the start of a long one, a text held, a count, or the element itself, or not", () => {
    const expect = (shown: Extract<StepAction, { kind: "expect" }>["shown"], locator: string | null = ASK) =>
      stepOf({ kind: "expect", ...(locator === null ? {} : { locator }), shown }, PAGE, AT, UI);
    assert.deepEqual(expect({ value: "Lyon" }), {
      at: AT,
      page: PAGE,
      kind: "expect",
      value: "Lyon",
      locator: ASK,
      code: `await expect(${ASK}).toHaveValue("Lyon");`,
    });
    assert.equal(expect({ text: "Quote sent" }).code, `await expect(${ASK}).toHaveText("Quote sent");`);
    const long = "x".repeat(MAX_EXPECTED_TEXT + 1);
    assert.deepEqual(
      [expect({ text: long }).value, expect({ text: long }).code],
      ["x".repeat(MAX_EXPECTED_TEXT), `await expect(${ASK}).toContainText("${"x".repeat(MAX_EXPECTED_TEXT)}");`],
    );
    assert.deepEqual(expect(undefined), { at: AT, page: PAGE, kind: "expect", locator: ASK, code: `await expect(${ASK}).toBeVisible();` });
    // A text held, a count, and what is expected not to be.
    assert.deepEqual(
      [expect({ contains: "Quote" }), expect({ contains: long }), expect({ count: 3 })].map(({ value, code }) => [value, code]),
      [
        ["Quote", `await expect(${ASK}).toContainText("Quote");`],
        ["x".repeat(MAX_EXPECTED_TEXT), `await expect(${ASK}).toContainText("${"x".repeat(MAX_EXPECTED_TEXT)}");`],
        ["3", `await expect(${ASK}).toHaveCount(3);`],
      ],
    );
    // A text whatever its case, and a pattern, kept whole however long.
    const pattern = { pattern: long, flags: "i" };
    assert.deepEqual(
      [
        expect({ text: "quote", ignoreCase: true }),
        expect({ contains: long, ignoreCase: true }),
        expect({ text: pattern }),
        expect({ value: { pattern: "^1", flags: "" } }),
      ].map(({ value, code }) => [value, code]),
      [
        ["quote", `await expect(${ASK}).toHaveText("quote", { ignoreCase: true });`],
        ["x".repeat(MAX_EXPECTED_TEXT), `await expect(${ASK}).toContainText("${"x".repeat(MAX_EXPECTED_TEXT)}", { ignoreCase: true });`],
        [`/${long}/i`, `await expect(${ASK}).toHaveText(/${long}/i);`],
        ["/^1/", `await expect(${ASK}).toHaveValue(/^1/);`],
      ],
    );
    const not = (shown: Extract<StepAction, { kind: "expect" }>["shown"]) => stepOf({ kind: "expect", locator: ASK, shown, not: true }, PAGE, AT, UI).code;
    assert.deepEqual(
      [not(undefined), not({ text: long }), not({ count: 0 })],
      [`await expect(${ASK}).toBeHidden();`, `await expect(${ASK}).not.toHaveText("${long}");`, `await expect(${ASK}).not.toHaveCount(0);`],
    );
    assert.deepEqual(expect({ text: "Sent" }, null), {
      at: AT,
      page: PAGE,
      kind: "expect",
      code: "// no locator tells the element apart: give it a label, a role and name, or a test id.",
    });
  });
});
