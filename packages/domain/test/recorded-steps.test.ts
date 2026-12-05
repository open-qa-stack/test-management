import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { withStep, type RecordedStep } from "../src/index.ts";

const PAGE = { url: "http://localhost:3000/quote", title: "Quote" };
const FIELD = 'page.getByLabel("City", { exact: true })';
const fill = (value: string, locator: string | null = FIELD): Omit<RecordedStep, "number"> => ({
  kind: "fill",
  at: "2026-12-05T01:00:00.000Z",
  page: PAGE,
  ...(locator === null ? {} : { locator }),
  value,
  code: `await ${locator ?? "page.locator(':focus')"}.fill(${JSON.stringify(value)});`,
});

describe("the steps of a recording", () => {
  it("are numbered in their order", () => {
    const click = { kind: "click", at: "2026-12-05T01:00:00.000Z", page: PAGE, code: "await page.getByRole('button').click();" } as const;
    assert.deepEqual(
      withStep(withStep([], click), fill("L")).map(({ number, kind }) => [number, kind]),
      [
        [1, "click"],
        [2, "fill"],
      ],
    );
  });

  it("fill a field typed in again once, with what it holds last, but another field or one without a locator", () => {
    const steps = withStep(withStep(withStep([], fill("L")), fill("Ly")), fill("Lyon"));
    assert.deepEqual(
      steps.map(({ number, value }) => [number, value]),
      [[1, "Lyon"]],
    );
    assert.equal(withStep(steps, fill("x", 'page.getByLabel("Zip", { exact: true })')).length, 2);
    assert.equal(withStep(withStep([], fill("a", null)), fill("ab", null)).length, 2);
  });
});
