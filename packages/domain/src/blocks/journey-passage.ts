import type { QaStep, QaStepRole } from "../report/qa-view.ts";
import type { ChainedBlock, ChainedRelay, PassedLink } from "./journey.ts";

/** A step of a passage that is a block or a relay, with how it ended. */
type RoledStep = Pick<QaStep, "state" | "duration"> & { readonly role: QaStepRole };

/** The steps that are blocks or relays, depth first, in the order of the report. */
function roledSteps(steps: readonly QaStep[]): RoledStep[] {
  return steps.flatMap((step) => [
    ...(step.role === undefined ? [] : [{ role: step.role, state: step.state, duration: step.duration }]),
    ...roledSteps(step.steps),
  ]);
}

/** Whether a step is that of a link of the chain. */
function isStepOf(link: ChainedBlock | ChainedRelay, { role }: RoledStep): boolean {
  if (link.kind === "block") return role.kind === "block" && role.application === link.application && role.name === link.name;
  return role.kind === "relay" && role.from === link.from && role.to === link.to;
}

/**
 * The chain of a journey with how each of its blocks and relays ended in a passage.
 *
 * @remarks
 * The links are matched with the steps of the passage that are blocks or relays, in order. Once a link failed, or the
 * passage holds no step for it, those after it are not run.
 *
 * @param chain - The blocks and the relays of the journey, in the order of its code.
 * @param steps - The steps of the passage, as the report gives them; none before a first passage.
 * @returns The links, each with how it ended; without it, before a first passage.
 */
export function journeyPassage(chain: readonly (ChainedBlock | ChainedRelay)[], steps: readonly QaStep[] | undefined): PassedLink[] {
  if (steps === undefined) return [...chain];
  const roled = roledSteps(steps);
  let next = 0;
  let stopped = false;
  return chain.map((link) => {
    const at = stopped ? -1 : roled.findIndex((step, index) => index >= next && isStepOf(link, step));
    if (at === -1) {
      stopped = true;
      return { ...link, passage: { state: "not_run" } };
    }
    const { state, duration } = roled[at]!;
    next = at + 1;
    stopped = state === "failed";
    return { ...link, passage: { state, duration } };
  });
}
