import { describe, expect, it } from "vitest";
import { locatorElement } from "../src/browsing/locator-element.ts";

describe("locatorElement", () => {
  it("reads back an element found by role, with or without its name", () => {
    expect(locatorElement('page.getByRole("button", { name: "Pay \\"now\\"", exact: true })')).toEqual({ role: "button", name: 'Pay "now"' });
    expect(locatorElement('page.getByRole("navigation")')).toEqual({ role: "navigation" });
  });

  it("reads back an element found by label, placeholder, test id, text or CSS selector", () => {
    expect(locatorElement('page.getByLabel("Email", { exact: true })')).toEqual({ label: "Email" });
    expect(locatorElement('page.getByPlaceholder("Date of Birth", { exact: true })')).toEqual({ placeholder: "Date of Birth" });
    expect(locatorElement('page.getByTestId("total")')).toEqual({ testId: "total" });
    expect(locatorElement('page.getByText("Welcome", { exact: true })')).toEqual({ text: "Welcome" });
    expect(locatorElement('page.locator("div.row > a[href=\\"/\\"]")')).toEqual({ css: 'div.row > a[href="/"]' });
    expect(locatorElement('page.getByRole("dialog").locator("#pay")')).toEqual({ css: "#pay", within: { role: "dialog" } });
  });

  it("reads back the part of the page that holds the element", () => {
    expect(locatorElement('page.getByRole("row", { name: "Ada" }).getByRole("button", { name: "Edit", exact: true })')).toEqual({
      role: "button",
      name: "Edit",
      within: { role: "row", name: "Ada" },
    });
    expect(locatorElement('page.getByRole("list").getByText("Ada", { exact: true })')).toEqual({ text: "Ada", within: { role: "list" } });
  });

  it("reads back what narrows the element and the part that holds it", () => {
    expect(locatorElement('page.getByRole("row").filter({ hasText: "Ly \\"on\\"" }).nth(2).getByRole("button", { name: "Pay", exact: true }).first()')).toEqual(
      { role: "button", name: "Pay", filters: [{ first: true }], within: { role: "row", filters: [{ hasText: 'Ly "on"' }, { nth: 2 }] } },
    );
    expect(locatorElement('page.getByLabel("City", { exact: true }).last()')).toEqual({ label: "City", filters: [{ last: true }] });
    expect(locatorElement('page.getByTestId("pay").filter({ hasText: "Pay" })')).toEqual({ testId: "pay", filters: [{ hasText: "Pay" }] });
    expect(locatorElement('page.getByText("Ada", { exact: true }).nth(0)')).toEqual({ text: "Ada", filters: [{ nth: 0 }] });
    expect(locatorElement('page.getByRole("button").first().visible()')).toBeUndefined();
  });

  it("reads back a text or a pattern held or not, and whether the element is visible", () => {
    expect(locatorElement('page.getByRole("row").filter({ hasText: /ly[/]on\\/x/i }).filter({ hasNotText: "Paris" })')).toEqual({
      role: "row",
      filters: [{ hasText: { pattern: "ly[/]on\\/x", flags: "i" } }, { hasNotText: "Paris" }],
    });
    expect(locatorElement('page.getByRole("row").filter({ hasNotText: /^Total$/ }).filter({ visible: false })')).toEqual({
      role: "row",
      filters: [{ hasNotText: { pattern: "^Total$", flags: "" } }, { visible: false }],
    });
    expect(locatorElement('page.locator("li").filter({ visible: true })')).toEqual({ css: "li", filters: [{ visible: true }] });
  });

  it("reads back an element each element found holds or not, narrowed or not", () => {
    expect(
      locatorElement('page.getByRole("row").filter({ has: page.getByRole("button", { name: "Pay", exact: true }).first() }).getByRole("cell").last()'),
    ).toEqual({
      role: "cell",
      filters: [{ last: true }],
      within: { role: "row", filters: [{ has: { role: "button", name: "Pay", filters: [{ first: true }] } }] },
    });
    expect(locatorElement('page.getByRole("listitem").filter({ hasNot: page.getByText("Sold", { exact: true }) })')).toEqual({
      role: "listitem",
      filters: [{ hasNot: { text: "Sold" } }],
    });
    // An element held holds no element in turn, and is found on the page itself.
    expect(locatorElement('page.getByRole("row").filter({ has: page.getByRole("cell").filter({ has: page.getByRole("button") }) })')).toBeUndefined();
    expect(locatorElement('page.getByRole("row").filter({ has: page.getByRole("cell") )')).toBeUndefined();
    expect(locatorElement('page.getByRole("row").filter({ has: other.getByRole("cell") })')).toBeUndefined();
  });

  it("gives nothing for any other code", () => {
    expect(locatorElement('page.locator("#pay").click()')).toBeUndefined();
    expect(locatorElement('other.getByRole("button")')).toBeUndefined();
    expect(locatorElement("page")).toBeUndefined();
    // Only a part of the page found by its role, its name held, holds an element; and only one does.
    expect(locatorElement('page.getByLabel("City", { exact: true }).getByRole("option")')).toBeUndefined();
    expect(locatorElement('page.getByRole("row", { name: "Ada", exact: true }).getByRole("cell")')).toBeUndefined();
    expect(locatorElement('page.getByRole("table").getByRole("row").getByRole("cell")')).toBeUndefined();
    expect(locatorElement('page.getByRole("button"); process.exit()')).toBeUndefined();
  });
});
