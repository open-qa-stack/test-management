import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ForbiddenArea, ResolvedConfig } from "@open-qa-stack/domain";
import { moduleSyntax } from "@open-qa-stack/tools";
import { forbiddenByApplication, forbiddenErrors } from "../src/designer/spec-rules.ts";

/** What a test refuses, as the gate reads its code. */
async function refusals(code: string, areas: readonly ForbiddenArea[]): Promise<string[]> {
  const syntax = await moduleSyntax(code);
  assert.ok(syntax.ok);
  return forbiddenErrors(code, syntax.outline.locators, areas);
}

const test = (body: string) => `test("x", async ({ page }) => {\n${body}\n});\n`;

describe("the gate of what the people of the project forbid the agents", () => {
  it("names the areas of each application in an environment, those of every environment with them", () => {
    const config = {
      applications: [
        {
          id: "shop",
          forbidden: [
            { name: "Admin", page: "/admin" },
            { name: "Staging", page: "/x", environment: "staging" },
          ],
        },
        { id: "desk", forbidden: [{ name: "Staging", page: "/y", environment: "staging" }] },
        { id: "ledger" },
      ],
    } as unknown as ResolvedConfig;
    assert.deepEqual(forbiddenByApplication(config, "local"), { shop: [{ name: "Admin", page: "/admin" }] });
    assert.deepEqual(Object.keys(forbiddenByApplication(config, "staging")), ["shop", "desk"]);
  });

  it("refuses a page forbidden the test opens, once, whatever its query", async () => {
    const admin = { name: "Admin", page: "/admin/*" };
    assert.deepEqual(await refusals(test(`await page.goto("/admin/users?x=1");\nawait page.goto('/admin/roles');`), [admin]), [
      'The test opens a page the people of the project forbid the agents, "Admin" (/admin/*): write the scenario without it.',
    ]);
    assert.deepEqual(await refusals(test(`await page.goto("/orders");`), [admin]), []);
  });

  it("refuses the locator of an element forbidden by role, label, placeholder, test id or text, on the pages the area covers the test opens", async () => {
    const areas: ForbiddenArea[] = [
      { name: "Any delete button", element: { role: "button" }, page: "/danger" },
      { name: "The email", element: { label: "Email" } },
      { name: "The payment", element: { testId: "pay" } },
      { name: "The birth date", element: { placeholder: "Date of Birth" } },
      { name: "The terms", element: { text: "I accept", within: { role: "dialog" } } },
      { name: "The submit of the form", page: "/form", element: { role: "button", name: "Submit" } },
    ];
    const used = test(
      [
        `await page.goto("/orders");`,
        `await page.getByLabel("Email").fill("x");`,
        `await page.getByTestId("pay").click();`,
        `await page.getByPlaceholder("Date of Birth").fill("1990-05-17");`,
        `await page.getByRole("dialog").getByText("I accept").click();`,
        `await page.getByRole("button", { name: "Submit" }).click();`,
        `await page.getByPlaceholder("Email").fill("y");`,
      ].join("\n"),
    );
    assert.deepEqual(await refusals(used, areas), [
      'The test uses getByLabel("Email"), which the people of the project forbid the agents as "The email": write the scenario without it.',
      'The test uses getByTestId("pay"), which the people of the project forbid the agents as "The payment": write the scenario without it.',
      'The test uses getByPlaceholder("Date of Birth"), which the people of the project forbid the agents as "The birth date": write the scenario without it.',
      'The test uses getByText("I accept"), which the people of the project forbid the agents as "The terms": write the scenario without it.',
    ]);
    assert.deepEqual(await refusals(test(`await page.goto("/form");\nawait page.getByRole("button", { name: "Submit" }).click();`), areas), [
      'The test uses getByRole("button", { name: "Submit" }), which the people of the project forbid the agents as "The submit of the form": write the scenario without it.',
    ]);
    assert.equal((await refusals(test(`await page.goto("/danger");\nawait page.getByRole("button", { name: "Go" }).click();`), areas)).length, 1);
  });
});
