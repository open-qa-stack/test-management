import type { Block } from "./block.ts";
import type { ChainedBlock, Journey } from "./journey.ts";

/** Where a value given to a block added to a journey comes from: what a block before gave back, or an object of the data of the test. */
export type AdditionSource = { readonly block: number; readonly data: string } | { readonly data: string };

/** A block a person adds to a journey, as the panel of the journey gives it. */
export interface JourneyAddition {
  /** The block, from the catalogue. */
  readonly block: Pick<Block, "application" | "name" | "title" | "path">;
  /** Where it goes: 0 at the start, `n` after the block numbered `n`. */
  readonly position: number;
  /** The source of each of its inputs, by its name. */
  readonly inputs: readonly { readonly name: string; readonly source: AdditionSource }[];
  /** What to verify after it, in the person's words. */
  readonly check: string;
}

/**
 * The sources a block added to a journey at a position may be given: what each block before it gives back, then the
 * objects of the data of the test the journey already reads. No other value is offered: a block passes a value to the
 * next only by what it gives back, and nothing is written in place.
 *
 * @param journey - The journey, as its code chains its blocks.
 * @param position - Where the block goes: 0 at the start, `n` after the block numbered `n`.
 * @returns The sources, the outputs of the blocks in their order first.
 */
export function additionSources(journey: Pick<Journey, "chain" | "data">, position: number): AdditionSource[] {
  const outputs = journey.chain.flatMap((link) =>
    link.kind === "block" && link.number <= position ? link.outputs.map((data) => ({ block: link.number, data })) : [],
  );
  const data = journey.data.filter(({ producer }) => producer === undefined).map(({ name }) => ({ data: name }));
  return [...outputs, ...data];
}

/**
 * Whether two sources are the same.
 *
 * @param one - A source.
 * @param other - Another.
 * @returns Whether both name the same output of the same block, or the same object of the data.
 */
export function sameSource(one: AdditionSource, other: AdditionSource): boolean {
  return one.data === other.data && ("block" in one ? "block" in other && one.block === other.block : !("block" in other));
}

/**
 * Writes what the agents are asked to add a block to a journey: the file of the journey, the block and where it goes,
 * where each of its inputs comes from, and what to verify after it, in the person's words. The agents change the journey
 * in its file, and the change waits in the review: nothing enters the repository before a person validates it.
 *
 * @param journey - The journey, as its code chains its blocks.
 * @param addition - The block added, where, with what, and what to verify after it.
 * @returns The request, in the words of the harness.
 */
export function additionRequest(journey: Pick<Journey, "path" | "chain">, addition: JourneyAddition): string {
  const { block, position, inputs, check } = addition;
  const after = journey.chain.find((link): link is ChainedBlock => link.kind === "block" && link.number === position);
  const place = after === undefined ? "at the start, before every block" : `after block ${position}, ${after.name}`;
  const given = inputs.map(({ name, source }) =>
    "block" in source ? `${name} ← what block ${source.block} gives back, bound to ${source.data}` : `${name} ← the test data ${source.data}`,
  );
  return [
    `Change the journey ${journey.path}: add the block ${block.name} ("${block.title}") of ${block.path}, ${place}.`,
    ...(given.length === 0 ? [] : [`Give it: ${given.join("; ")}.`]),
    `After it, verify: ${check.trim().replace(/\s+/g, " ")}`,
    "Keep every other step of the journey as it is.",
  ].join("\n");
}
