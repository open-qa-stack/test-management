import type { Block, BlockCatalog, BlockState } from "./block.ts";

/**
 * The titles whose latest result tells the state of a block: those of the blocks of a catalogue no other block bears,
 * which the reports can tell apart.
 *
 * @param catalog - The blocks, with what keeps some apart.
 * @returns Each such title once.
 */
export function stateTitles(catalog: BlockCatalog): string[] {
  const shared = sharedTitles(catalog);
  return [...new Set(catalog.items.map((block) => block.title).filter((title) => !shared.has(title)))];
}

/**
 * Gives each block of a catalogue the state of its last result: that of its step in the latest execution that ran it.
 *
 * @remarks
 * A block no execution ran has no state; nor has a block whose title another block bears, which the reports cannot
 * tell apart.
 *
 * @param catalog - The blocks, with what keeps some apart.
 * @param latest - The latest result of each title of a step, as the executions kept tell it.
 * @returns The blocks, in their order, each with its state when it has one.
 */
export function blockStates(catalog: BlockCatalog, latest: ReadonlyMap<string, BlockState>): Block[] {
  const shared = sharedTitles(catalog);
  return catalog.items.map((block) => {
    const state = shared.has(block.title) ? undefined : latest.get(block.title);
    return state === undefined ? block : { ...block, state };
  });
}

/** The titles two blocks bear. */
function sharedTitles(catalog: BlockCatalog): Set<string> {
  return new Set(catalog.anomalies.flatMap((anomaly) => (anomaly.kind === "duplicate_title" ? [anomaly.title] : [])));
}
