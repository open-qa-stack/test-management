import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { BrowsingRefusedError, cutSteps, type RecordedStep } from "../src/index.ts";

const PAGE = { url: "http://localhost:3000/", title: "Shop" };
const AT = "2026-12-05T04:00:00.000Z";
const STEPS: RecordedStep[] = [
  { number: 1, kind: "open", at: AT, page: PAGE, code: 'await page.goto("/");' },
  { number: 2, kind: "type", at: AT, page: PAGE, value: "abc", code: 'await page.keyboard.type("abc");', mark: { kind: "varied" } },
  { number: 3, kind: "press", at: AT, page: PAGE, value: "Enter", code: 'await page.keyboard.press("Enter");' },
];

describe("a step a person cuts out of a recording", () => {
  it("leaves the others in order, numbered from 1, each with its mark", () => {
    assert.deepEqual(cutSteps(STEPS, 1), [
      { ...STEPS[1], number: 1 },
      { ...STEPS[2], number: 2 },
    ]);
    assert.deepEqual(cutSteps(STEPS, 3), STEPS.slice(0, 2));
  });

  it("is refused for a step the recording does not have, and its only step", () => {
    assert.throws(
      () => cutSteps(STEPS, 4),
      (error) => error instanceof BrowsingRefusedError && error.message === "The recording has no step 4: cut one of steps 1 to 3.",
    );
    assert.throws(() => cutSteps(STEPS.slice(0, 1), 1), /A recording keeps at least one step: record the navigation again rather than cut its only step\./);
  });
});
