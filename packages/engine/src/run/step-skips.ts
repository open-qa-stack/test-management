import type { SkippableStep } from "@open-qa-stack/domain";

/**
 * The steps of a run a person asks to skip: a step reads its signal, leaves itself out when it is aborted before it
 * starts, and stops what it runs when it is aborted while it runs.
 */
export class StepSkips {
  readonly #asked = new Map<SkippableStep, AbortController>();

  /**
   * @param step - A step a person may skip.
   * @returns What tells the step it is skipped: aborted once it is.
   */
  signal(step: SkippableStep): AbortSignal {
    return this.#controller(step).signal;
  }

  /**
   * Skips a step: asking again changes nothing.
   *
   * @param step - The step.
   */
  skip(step: SkippableStep): void {
    this.#controller(step).abort();
  }

  #controller(step: SkippableStep): AbortController {
    const known = this.#asked.get(step) ?? new AbortController();
    this.#asked.set(step, known);
    return known;
  }
}
