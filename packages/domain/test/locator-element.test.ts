import { describe, expect, it } from "vitest";
import { locatorElement } from "../src/browsing/locator-element.ts";

describe("locatorElement", () => {
  it("reads back an element found by role, with or without its name", () => {
    expect(locatorElement('page.getByRole("button", { name: "Pay \\"now\\"", exact: true })')).toEqual({ role: "button", name: 'Pay "now"' });
    expect(locatorElement('page.getByRole("navigation")')).toEqual({ role: "navigation" });
  });

  it("reads back an element found by label, test id or text", () => {
    expect(locatorElement('page.getByLabel("Email", { exact: true })')).toEqual({ label: "Email" });
    expect(locatorElement('page.getByTestId("total")')).toEqual({ testId: "total" });
    expect(locatorElement('page.getByText("Welcome", { exact: true })')).toEqual({ text: "Welcome" });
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

  it("gives nothing for any other code", () => {
    expect(locatorElement('page.locator("#pay")')).toBeUndefined();
    expect(locatorElement('page.getByRole("button"); process.exit()')).toBeUndefined();
  });
});
