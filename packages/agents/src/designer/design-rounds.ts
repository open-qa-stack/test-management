import type { BatchEnd, DesignBatch } from "@open-qa-stack/domain";
import { countedTests, type DesignerOptions, type DesignOutcome } from "./designer.ts";
import { mergedOutcomes } from "./merged-outcomes.ts";
import type { DesignRun } from "./design-passes.ts";

/** What ends the batch of a design, the rounds it makes one after the other. */
export interface BatchLimits {
  /** The tests the batch may write; `null` for no bound. */
  readonly maxTests: number | null;
  /** The rounds in a row that may bring no new test. */
  readonly maxIdleRounds: number;
  /** When no round is started any more, in milliseconds since the epoch: the guardrail of the run. */
  readonly deadline: number;
  /** The clock, in milliseconds since the epoch. */
  readonly now: () => number;
}

/**
 * Designs the tests of a brief by rounds: each round is a design of its own, which plans what the tests of the
 * rounds before leave out, until the batch wrote the tests it may or its rounds bring nothing new.
 *
 * @remarks
 * A round is told its number, the scenarios the rounds before planned, and the scenarios its plan may hold:
 * what the batch may still write. A new test is one the round gave that passed, or fails because of the
 * application, at a path no round before gave. A round without one is idle; a round with one starts the
 * count of idle rounds again.
 *
 * The batch ends when it wrote the tests it may, after the idle rounds it may make in a row, when the
 * deadline passed before a round starts, or at a round a limit cut short, that could not start or that
 * repaired tests. Its first round is always made. The first three ends are those of a batch that went well:
 * what its rounds gave is given together, as the passes of a round give theirs.
 *
 * The visual tests, when the design makes some, are a design of their own, within the tests the batch may still
 * write. It comes once the first round is over, when another round follows: a batch that never runs out of new
 * tests still gives the visual ones the brief asks for. It comes again after the last round of a batch its idle
 * rounds ended before the deadline, when the rounds wrote tests since, which it builds on; a batch of one round
 * has it there alone. A visual design a limit cut short stops the batch as a round does.
 */
export class DesignRounds {
  readonly #options: DesignerOptions;
  readonly #limits: BatchLimits;
  readonly #round: DesignRun;
  readonly #visual: DesignRun | undefined;

  /**
   * @param options - What a design needs.
   * @param limits - What ends the batch.
   * @param round - Runs one round: the passes of a design, without its visual tests.
   * @param visual - Runs the design of the visual tests, when the design makes some.
   */
  public constructor(options: DesignerOptions, limits: BatchLimits, round: DesignRun, visual?: DesignRun) {
    this.#options = options;
    this.#limits = limits;
    this.#round = round;
    this.#visual = visual;
  }

  /**
   * Runs the rounds.
   *
   * @returns What they gave together, and how the batch went.
   */
  public async run(): Promise<DesignOutcome & { readonly batch: DesignBatch }> {
    const { maxTests, maxIdleRounds, deadline, now } = this.#limits;
    const seen = new Set<string>();
    const rounds: number[] = [];
    let merged: DesignOutcome = { ok: true, tests: [], journal: [] };
    let idle = 0;
    let endedBy: BatchEnd | undefined;
    const late = () => now() >= deadline;
    /** Runs one design of the batch, within the tests it may still write, and adds what it gave to the rest. */
    const design = async (run: DesignRun, changes: Partial<DesignerOptions>, name: string): Promise<DesignOutcome> => {
      const outcome = await run({
        ...this.#options,
        ...changes,
        planned: [...(this.#options.planned ?? []), ...(merged.planned ?? [])],
        ...(maxTests === null ? {} : { maxScenarios: maxTests - seen.size }),
      });
      const fresh = countedTests(outcome.tests).filter((test) => !seen.has(test.path));
      for (const test of fresh) seen.add(test.path);
      const said = { level: "info" as const, message: `${name}: ${fresh.length} new, ${seen.size}${maxTests === null ? "" : ` of ${maxTests}`} in the batch.` };
      rounds.push(fresh.length);
      merged = mergedOutcomes(merged, outcome, said);
      return outcome;
    };
    /** The tests of the batch once its visual design was last made; none before the first. */
    let pictured: number | undefined;
    let made = 0;
    const picture = async (): Promise<DesignOutcome> => {
      const outcome = await design(this.#visual!, { round: made + 1, visual: true }, "Visual tests");
      pictured = seen.size;
      return outcome;
    };
    while (endedBy === undefined) {
      made += 1;
      const outcome = await design(this.#round, { round: made }, `Round ${made}`);
      idle = rounds.at(-1) === 0 ? idle + 1 : 0;
      if (outcome.stoppedBy !== undefined || outcome.unstarted === true || outcome.repaired === true) endedBy = "stopped";
      else if (maxTests !== null && seen.size >= maxTests) endedBy = "tests";
      else if (idle >= maxIdleRounds) endedBy = "idle-rounds";
      else if (late()) endedBy = "guardrail";
      // The visual tests the brief asks for do not wait for rounds that may never run out of new tests.
      else if (made === 1 && this.#visual !== undefined && (await picture()).stoppedBy !== undefined) endedBy = "stopped";
    }
    // The visual tests build on every test the rounds gave: their design comes after the last round, unless nothing was written since it was made.
    if (this.#visual !== undefined && endedBy === "idle-rounds" && !late() && pictured !== seen.size) await picture();
    return { ...merged, batch: { rounds, tests: seen.size, endedBy } };
  }
}
