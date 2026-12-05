import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { navigationBrief } from "../src/index.ts";

describe("what a session started from a navigation recorded asks", () => {
  it("is the words of the person, then the navigation, step by step, as the lines of a Playwright test", () => {
    const brief = navigationBrief("Make it a regression test.", {
      id: "r-1",
      application: "shop",
      environment: "local",
      startedAt: "2026-12-05T01:01:00.000Z",
      stoppedAt: "2026-12-05T01:03:00.000Z",
      steps: [
        { number: 1, kind: "open", at: "2026-12-05T01:01:00.000Z", page: { url: "http://localhost:3000/", title: "Shop" }, code: 'await page.goto("/");' },
        {
          number: 2,
          kind: "fill",
          at: "2026-12-05T01:02:00.000Z",
          page: { url: "http://localhost:3000/", title: "Shop" },
          locator: 'page.getByLabel("Password", { exact: true })',
          code: 'await page.getByLabel("Password", { exact: true }).fill(process.env["AGENT_PASSWORD"]!);',
        },
      ],
    });
    assert.equal(
      brief,
      [
        "Make it a regression test.",
        "The person recorded a navigation on the application shop, in the environment local, to start from. Take it as the preamble of the tests asked for, and as the context of what they do: reuse the blocks that already do a part of it, or propose new ones. Its steps, as the lines of a Playwright test:",
        '1. await page.goto("/");\n2. await page.getByLabel("Password", { exact: true }).fill(process.env["AGENT_PASSWORD"]!);',
      ].join("\n\n"),
    );
  });
});
