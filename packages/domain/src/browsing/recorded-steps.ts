import type { RecordedStep } from "./shared-browser.ts";

/**
 * The steps of a recording once a step is added.
 *
 * @remarks
 * A field filled again right after it was filled makes no new step: the step before fills it with what it holds now,
 * as a test fills it once with the whole text.
 *
 * @param steps - The steps so far.
 * @param step - The step done, without its number.
 * @returns The steps, the last numbered after those before it.
 */
export function withStep(steps: readonly RecordedStep[], step: Omit<RecordedStep, "number">): RecordedStep[] {
  const last = steps.at(-1);
  if (last !== undefined && step.kind === "fill" && last.kind === "fill" && step.locator !== undefined && last.locator === step.locator)
    return [...steps.slice(0, -1), { ...step, number: last.number }];
  return [...steps, { ...step, number: steps.length + 1 }];
}
