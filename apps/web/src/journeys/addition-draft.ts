import { additionSources, sameSource, type AdditionSource, type Block, type JourneyAddition, type JourneyReading } from "@open-qa-stack/domain/sessions";

/** A block a person is adding to a journey, as the panel holds it while it is not given whole. */
export interface AdditionDraft {
  /** The block chosen in the catalogue; none before one is. */
  readonly block?: Block;
  /** Where it goes: 0 at the start, `n` after the block numbered `n`. */
  readonly position: number;
  /** The source given each of its inputs, by its name. */
  readonly sources: Readonly<Record<string, AdditionSource>>;
  /** The inputs whose source the position chosen since no longer offers, to give again. */
  readonly lost: readonly string[];
  /** What to verify after it, in the person's words. */
  readonly check: string;
}

/**
 * A draft without a block, placed after the last block of the journey.
 *
 * @param journey - The journey.
 * @returns The draft.
 */
export function emptyDraft(journey: Pick<JourneyReading, "chain">): AdditionDraft {
  const numbers = journey.chain.flatMap((link) => (link.kind === "block" ? [link.number] : []));
  return { position: Math.max(0, ...numbers), sources: {}, lost: [], check: "" };
}

/**
 * The value of a source in a list to pick from.
 *
 * @param source - The source.
 * @returns A value no other source has.
 */
export function sourceKey(source: AdditionSource): string {
  return "block" in source ? `${source.block}:${source.data}` : `:${source.data}`;
}

/**
 * The draft with another block: what was given its inputs goes with the former one.
 *
 * @param draft - The draft.
 * @param block - The block chosen.
 * @returns The draft.
 */
export function withBlock(draft: AdditionDraft, block: Block): AdditionDraft {
  return { ...draft, block, sources: {}, lost: [] };
}

/**
 * The draft at another position: each source the position no longer offers is taken back, and its input told to give again.
 *
 * @param draft - The draft.
 * @param journey - The journey.
 * @param position - The position chosen.
 * @returns The draft.
 */
export function placedAt(draft: AdditionDraft, journey: Pick<JourneyReading, "chain" | "data">, position: number): AdditionDraft {
  const offered = additionSources(journey, position);
  const entries = Object.entries(draft.sources);
  const kept = entries.filter(([, source]) => offered.some((other) => sameSource(source, other)));
  const taken = entries.filter(([name]) => !kept.some(([other]) => other === name)).map(([name]) => name);
  return { ...draft, position, sources: Object.fromEntries(kept), lost: [...draft.lost, ...taken] };
}

/**
 * The draft with a source given an input, or taken back.
 *
 * @param draft - The draft.
 * @param name - The name of the input.
 * @param source - Its source; none to take it back.
 * @returns The draft.
 */
export function givenSource(draft: AdditionDraft, name: string, source: AdditionSource | undefined): AdditionDraft {
  const { [name]: _former, ...others } = draft.sources;
  return { ...draft, sources: source === undefined ? others : { ...others, [name]: source }, lost: draft.lost.filter((other) => other !== name) };
}

/**
 * The addition a draft gives, once whole: a block, a source for each of its inputs, and what to verify.
 *
 * @param draft - The draft.
 * @returns The addition; none while the draft is not whole.
 */
export function additionOf(draft: AdditionDraft): JourneyAddition | undefined {
  const { block, position, sources, check } = draft;
  if (block === undefined || check.trim() === "") return undefined;
  const inputs = block.inputs.map(({ name }) => ({ name, source: sources[name] }));
  if (inputs.some(({ source }) => source === undefined)) return undefined;
  return { block, position, inputs: inputs as JourneyAddition["inputs"], check };
}

/**
 * The places a block already holds in a journey.
 *
 * @param journey - The journey.
 * @param block - The block.
 * @returns The numbers it bears in the chain, in order.
 */
export function ranksOf(journey: Pick<JourneyReading, "chain">, block: Pick<Block, "path" | "name">): number[] {
  return journey.chain.flatMap((link) => (link.kind === "block" && link.path === block.path && link.name === block.name ? [link.number] : []));
}

/**
 * The blocks of the catalogue whose title, name or application holds the words searched.
 *
 * @param blocks - The blocks of the catalogue.
 * @param words - The words searched.
 * @returns The blocks, in the order of the catalogue.
 */
export function blocksMatching(blocks: readonly Block[], words: string): Block[] {
  const searched = words.trim().toLowerCase();
  return blocks.filter(({ title, name, application }) => [title, name, application].some((text) => text.toLowerCase().includes(searched)));
}

/**
 * Why the panel lists no block: the catalogue holds none, or none holds the words searched.
 *
 * @param blocks - The blocks of the catalogue.
 * @returns The key of the text that says it.
 */
export function noBlockKey(blocks: readonly Block[]): "journey.add.empty" | "journey.add.none" {
  return blocks.length === 0 ? "journey.add.empty" : "journey.add.none";
}
