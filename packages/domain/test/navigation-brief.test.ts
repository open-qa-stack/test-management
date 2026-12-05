import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { BrowsingRefusedError, navigationBrief, type Recording } from "../src/index.ts";

/** A navigation recorded: the page opened, then a password filled. */
const RECORDING: Recording = {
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
};

describe("what a session started from a navigation recorded asks", () => {
  it("is the navigation, step by step, as the lines of a Playwright test, told after the words of the person", () => {
    const brief = navigationBrief(RECORDING);
    assert.equal(
      brief,
      [
        "The person recorded a navigation on the application shop, in the environment local, to start from. Take it as the preamble of the tests asked for, and as the context of what they do: reuse the blocks that already do a part of it, or propose new ones. Its steps, as the lines of a Playwright test:",
        '1. await page.goto("/");\n2. await page.getByLabel("Password", { exact: true }).fill(process.env["AGENT_PASSWORD"]!);',
      ].join("\n\n"),
    );
  });

  it("says which tabs of other applications the steps are done on", () => {
    const crossing = { ...RECORDING, steps: [RECORDING.steps[0]!, { ...RECORDING.steps[1]!, application: "customer-desk" }] };
    assert.match(
      navigationBrief(crossing),
      /\n\nIt crosses applications: the steps on customerDeskPage are done on a tab of customer-desk, opened with context\.newPage\(\), as a journey does\.$/,
    );
  });

  it("says which step the person points at, its page and its element, and refuses a step the recording does not have", () => {
    assert.match(
      navigationBrief(RECORDING, 2),
      /\n\nThe person points at step 2, done on the page Shop, on the element page\.getByLabel\("Password", \{ exact: true \}\): what they ask is about it first\.$/,
    );
    const untitled = { ...RECORDING, steps: [{ ...RECORDING.steps[0]!, page: { url: "http://localhost:3000/", title: "" } }] };
    assert.match(navigationBrief(untitled, 1), /points at step 1, done on the page http:\/\/localhost:3000\/: what/);
    assert.throws(
      () => navigationBrief(RECORDING, 3),
      (error: unknown) => error instanceof BrowsingRefusedError && /point at one of steps 1 to 2/.test(error.message),
    );
  });
});
