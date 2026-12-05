import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { stepOf, type StepAction } from "../src/index.ts";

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
});
