import type { Block, BlockCatalog, BlockState } from "./block.ts";

/** The titles each identifier of a block was kept with, the current one included. */
export type BlockTitles = ReadonlyMap<string, readonly string[]>;

/**
 * The titles whose latest result tells the state of a block: those of the blocks of a catalogue no other block bears,
 * which the reports can tell apart, and those a block of an identifier was kept with before and no other block bears.
 *
 * @param catalog - The blocks, with what keeps some apart.
 * @param titles - The titles each identifier was kept with; none by default.
 * @returns Each such title once.
 */
export function stateTitles(catalog: BlockCatalog, titles: BlockTitles = new Map()): string[] {
  const owned = ownedTitles(catalog, titles);
  return [...new Set(catalog.items.flatMap((block) => owned.get(block) ?? []))];
}

/**
 * Gives each block of a catalogue the state of its last result: that of its step in the latest execution that ran it,
 * under its title or, for a block of an identifier, under a title it was kept with before.
 *
 * @remarks
 * A block no execution ran has no state; nor has a block whose title another block bears, which the reports cannot
 * tell apart. A former title another block bears now, or that another identifier was kept with too, tells nothing.
 *
 * @param catalog - The blocks, with what keeps some apart.
 * @param latest - The latest result of each title of a step, as the executions kept tell it.
 * @param titles - The titles each identifier was kept with; none by default.
 * @returns The blocks, in their order, each with its state when it has one.
 */
export function blockStates(catalog: BlockCatalog, latest: ReadonlyMap<string, BlockState>, titles: BlockTitles = new Map()): Block[] {
  const owned = ownedTitles(catalog, titles);
  return catalog.items.map((block) => {
    const states = (owned.get(block) ?? []).flatMap((title) => latest.get(title) ?? []);
    // The latest of its results, that of its current title on a tie.
    const state = states.reduce<BlockState | undefined>((last, next) => (last === undefined || next.ranAt > last.ranAt ? next : last), undefined);
    return state === undefined ? block : { ...block, state };
  });
}

/** The titles whose results are those of each block: its own, then its former ones, none another block or identifier bears. */
function ownedTitles(catalog: BlockCatalog, titles: BlockTitles): Map<Block, string[]> {
  const shared = new Set(catalog.anomalies.flatMap((anomaly) => (anomaly.kind === "duplicate_title" ? [anomaly.title] : [])));
  const current = new Set(catalog.items.map(({ title }) => title));
  const kept = [...titles.values()].flat();
  const owned = new Map<Block, string[]>();
  for (const block of catalog.items) {
    if (shared.has(block.title)) continue;
    const former = (block.id === undefined ? [] : (titles.get(block.id) ?? [])).filter(
      (title) => title !== block.title && !current.has(title) && kept.filter((other) => other === title).length === 1,
    );
    owned.set(block, [block.title, ...former]);
  }
  return owned;
}
