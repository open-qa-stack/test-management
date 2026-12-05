import { BrowsingRefusedError } from "./browsing-errors.ts";
import type { RecordedStep } from "./shared-browser.ts";

/**
 * The steps of a recording once a person cut one out: those after it move up a number, so that the steps stay numbered
 * from 1, in order.
 *
 * @param steps - The steps of the recording.
 * @param number - The number of the step to cut.
 * @returns The steps that are left.
 * @throws {@link BrowsingRefusedError} saying what to do, for a step the recording does not have, and its only step.
 */
export function cutSteps(steps: readonly RecordedStep[], number: number): RecordedStep[] {
  if (!steps.some((step) => step.number === number))
    throw new BrowsingRefusedError(`The recording has no step ${number}: cut one of steps 1 to ${steps.length}.`);
  if (steps.length === 1) throw new BrowsingRefusedError("A recording keeps at least one step: record the navigation again rather than cut its only step.");
  return steps.filter((step) => step.number !== number).map((step, rank) => ({ ...step, number: rank + 1 }));
}
