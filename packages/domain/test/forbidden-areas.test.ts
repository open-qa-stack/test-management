import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { coversPage, forbiddenAreas, forbiddenElements, forbiddenPage, type Application, type ForbiddenArea } from "../src/index.ts";
import { errorsOf, validateVariant } from "./helpers.ts";

type Applications = Record<string, unknown>[];

const forbid = (areas: unknown[]) => validateVariant((config) => ((config["applications"] as Applications)[0]!["forbidden"] = areas));

describe("what the people of a project forbid the agents in an application", () => {
  it("is read from the configuration: a page, an element of every page, or a zone of some pages, in an environment or all", () => {
    const areas = [
      { name: "The administration", page: "/admin/*" },
      { name: "The deletion of an account", element: { role: "button", name: "Delete the account" } },
      { name: "The payment form", page: "/checkout", element: { testId: "payment", within: { role: "region", name: "Pay" } }, environment: "local" },
      { name: "The birth date", element: { placeholder: "Date of Birth" } },
    ];
    const read = forbid(areas);
    assert.ok(read.ok);
    assert.deepEqual(read.config.applications[0]!.forbidden, areas);
  });

  it("refuses an area that names neither a page nor an element, a page that is no path, an element no locator finds or two find, and an environment not declared", () => {
    const paths = (areas: unknown[]) => errorsOf(forbid(areas)).map(({ path }) => path);
    assert.ok(paths([{ name: "Everything" }]).includes("/applications/0/forbidden/0"));
    assert.ok(paths([{ name: "Admin", page: "admin" }]).includes("/applications/0/forbidden/0/page"));
    assert.ok(paths([{ name: "A div", element: { css: "div" } }]).includes("/applications/0/forbidden/0/element/css"));
    for (const element of [{ role: "button", label: "Delete" }, { label: "Delete", name: "Delete" }, { within: { role: "row" } }])
      assert.deepEqual(
        errorsOf(forbid([{ name: "Two ways", element }])).map(({ path, rule }) => [path, rule]),
        [["/applications/0/forbidden/0/element", "designated-element"]],
      );
    const errors = errorsOf(forbid([{ name: "Admin", page: "/admin", environment: "production" }]));
    assert.deepEqual(
      errors.map(({ path, rule }) => [path, rule]),
      [["/applications/0/forbidden/0/environment", "unknown-reference"]],
    );
  });
});

describe("the areas forbidden on a page", () => {
  const admin: ForbiddenArea = { name: "Admin", page: "/admin/*" };
  const deletion: ForbiddenArea = { name: "Delete", element: { role: "button", name: "Delete" } };
  const payment: ForbiddenArea = { name: "Pay", page: "/checkout", element: { testId: "payment" }, environment: "local" };
  const application = { forbidden: [admin, deletion, payment] } as Application;

  it("are those of every environment, and those of the environment named", () => {
    assert.deepEqual(forbiddenAreas(application, "local"), [admin, deletion, payment]);
    assert.deepEqual(forbiddenAreas(application, "staging"), [admin, deletion]);
    assert.deepEqual(forbiddenAreas({} as Application, "local"), []);
  });

  it("cover the paths their pattern takes whole, a star standing for any characters, and every path when they name none", () => {
    assert.ok(coversPage(admin, "/admin/users"));
    assert.ok(!coversPage(admin, "/admin"));
    assert.ok(!coversPage(admin, "/old/admin/users"));
    assert.ok(coversPage({ name: "Dot", page: "/a.b(c)" }, "/a.b(c)"));
    assert.ok(!coversPage({ name: "Dot", page: "/a.b" }, "/aXb"));
    assert.ok(coversPage(deletion, "/anywhere"));
  });

  it("forbid a page whole when they name no element, and an element of the pages they cover otherwise", () => {
    assert.equal(forbiddenPage([admin, deletion], "/admin/users"), admin);
    assert.equal(forbiddenPage([admin, deletion], "/quotes"), undefined);
    assert.deepEqual(forbiddenElements([admin, deletion, payment], "/checkout"), [deletion, payment]);
    assert.deepEqual(forbiddenElements([admin, deletion, payment], "/quotes"), [deletion]);
  });
});
