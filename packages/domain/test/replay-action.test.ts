import { describe, expect, it } from "vitest";
import { BrowsingRefusedError, replayActionOf, type RecordedStep } from "../src/index.ts";

const PAGE = { url: "http://localhost:3000/", title: "Shop" };
const AT = "2026-12-05T01:00:00.000Z";
const CITY = 'page.getByLabel("City", { exact: true })';
const PAY = 'page.getByRole("button", { name: "Pay", exact: true })';
const step = (kind: RecordedStep["kind"], rest: Partial<RecordedStep> = {}): RecordedStep => ({ number: 3, kind, at: AT, page: PAGE, code: "", ...rest });

describe("what a browser does to replay a step of a recording", () => {
  it("opens the address of a step that opens a page", () => {
    expect(replayActionOf(step("open", { value: "/" }))).toEqual({ kind: "goto", url: "/" });
    expect(replayActionOf(step("goto", { value: "https://example.com/" }))).toEqual({ kind: "goto", url: "https://example.com/" });
  });

  it("acts on the element of its locator, with the value recorded", () => {
    expect(replayActionOf(step("click", { locator: PAY }))).toEqual({ kind: "click", element: { role: "button", name: "Pay" } });
    expect(replayActionOf(step("select", { locator: CITY, value: "Lyon" }))).toEqual({ kind: "select", element: { label: "City" }, value: "Lyon" });
    expect(replayActionOf(step("fill", { locator: CITY, value: "Lyon", mark: { kind: "varied" } }))).toEqual({
      kind: "fill",
      element: { label: "City" },
      value: { value: "Lyon" },
    });
  });

  it("reads a secret, or a credential, from the variable that holds it", () => {
    expect(replayActionOf(step("fill", { locator: CITY, mark: { kind: "secret", variable: "SHOP_CITY" } }))).toEqual({
      kind: "fill",
      element: { label: "City" },
      value: { variable: "SHOP_CITY" },
    });
    expect(replayActionOf(step("fill", { locator: CITY, code: `await ${CITY}.fill(process.env.SHOP_PASSWORD!);` }))).toEqual({
      kind: "fill",
      element: { label: "City" },
      value: { variable: "SHOP_PASSWORD" },
    });
    expect(replayActionOf(step("type", { mark: { kind: "secret", variable: "CODE" } }))).toEqual({ kind: "type", text: { variable: "CODE" } });
  });

  it("checks what an element shows as the line of the step expects it, or only that it is visible or hidden, or that it does not show it", () => {
    const expecting = (code: string, value?: string) => replayActionOf(step("expect", { locator: CITY, code, ...(value === undefined ? {} : { value }) }));
    expect(expecting(`await expect(${CITY}).toHaveValue("Lyon");`, "Lyon")).toEqual({ kind: "expect", element: { label: "City" }, shows: { value: "Lyon" } });
    expect(expecting(`await expect(${CITY}).toHaveText("Lyon");`, "Lyon")).toEqual({ kind: "expect", element: { label: "City" }, shows: { text: "Lyon" } });
    expect(expecting(`await expect(${CITY}).toContainText("Ly");`, "Ly")).toEqual({ kind: "expect", element: { label: "City" }, shows: { contains: "Ly" } });
    expect(expecting(`await expect(${CITY}).toBeVisible();`)).toEqual({ kind: "expect", element: { label: "City" } });
    // A line that says no check it knows only expects the element visible.
    expect(expecting(`// ${CITY} is expected`)).toEqual({ kind: "expect", element: { label: "City" } });
    expect(expecting(`await expect(${CITY}).toHaveCount(2);`, "2")).toEqual({ kind: "expect", element: { label: "City" }, shows: { count: 2 } });
    expect(expecting(`await expect(${CITY}).toBeHidden();`)).toEqual({ kind: "expect", element: { label: "City" }, not: true });
    // A check expected not to hold, whatever the locator says.
    const named = 'page.getByRole("button", { name: ".toHaveText(" })';
    expect(replayActionOf(step("expect", { locator: named, code: `await expect(${named}).not.toHaveText("Saved");`, value: "Saved" }))).toEqual({
      kind: "expect",
      element: { role: "button", name: ".toHaveText(" },
      shows: { text: "Saved" },
      not: true,
    });
    expect(expecting(`await expect(${CITY}).not.toHaveValue("Lyon");`, "Lyon")).toMatchObject({ shows: { value: "Lyon" }, not: true });
    expect(expecting(`await expect(${CITY}).not.toContainText("Ly");`, "Ly")).toMatchObject({ shows: { contains: "Ly" }, not: true });
    expect(expecting(`await expect(${CITY}).not.toHaveCount(0);`, "0")).toMatchObject({ shows: { count: 0 }, not: true });
    // A text whatever its case, and a pattern.
    expect(expecting(`await expect(${CITY}).toHaveText("lyon", { ignoreCase: true });`, "lyon")).toMatchObject({ shows: { text: "lyon", ignoreCase: true } });
    expect(expecting(`await expect(${CITY}).not.toContainText("ly", { ignoreCase: true });`, "ly")).toMatchObject({
      shows: { contains: "ly", ignoreCase: true },
      not: true,
    });
    expect(expecting(`await expect(${CITY}).toHaveText(/^ly\\/on$/i);`, "/^ly\\/on$/i")).toMatchObject({
      shows: { text: { pattern: "^ly\\/on$", flags: "i" } },
    });
    expect(expecting(`await expect(${CITY}).toHaveValue(/\\d+/);`, "/\\d+/")).toMatchObject({ shows: { value: { pattern: "\\d+", flags: "" } } });
  });

  it("types, presses and moves in the history", () => {
    expect(replayActionOf(step("type", { value: "abc" }))).toEqual({ kind: "type", text: { value: "abc" } });
    expect(replayActionOf(step("press", { value: "Enter" }))).toEqual({ kind: "press", key: "Enter" });
    for (const kind of ["back", "forward", "reload"] as const) expect(replayActionOf(step(kind))).toEqual({ kind });
    expect(replayActionOf(step("click", { locator: 'page.getByRole("row").filter({ hasText: "Lyon" }).getByRole("button").first()' }))).toEqual({
      kind: "click",
      element: { role: "button", filters: [{ first: true }], within: { role: "row", filters: [{ hasText: "Lyon" }] } },
    });
    // On the tab of another application, the element is found by the locator its tab names.
    expect(replayActionOf(step("click", { locator: CITY.replace("page.", "customerDeskPage."), application: "customer-desk" }))).toEqual({
      kind: "click",
      element: { label: "City" },
    });
  });

  it("refuses a step on an element no locator tells apart, and a password not kept, saying what to do", () => {
    expect(() => replayActionOf(step("click"))).toThrow(
      new BrowsingRefusedError("Step 3 acts on an element no locator tells apart: cut it out of the recording, or record it again."),
    );
    expect(() => replayActionOf(step("click", { locator: 'page.locator("#pay").focus()' }))).toThrow(BrowsingRefusedError);
    // A step on the tab of another application acts on its tab, which its locator names.
    expect(() => replayActionOf(step("click", { locator: CITY, application: "desk" }))).toThrow(BrowsingRefusedError);
    expect(() => replayActionOf(step("fill", { locator: CITY, code: "// A password was typed." }))).toThrow(
      "Step 3 typed a password the recording does not keep: mark it a secret, read from a variable, then replay it.",
    );
  });
});
