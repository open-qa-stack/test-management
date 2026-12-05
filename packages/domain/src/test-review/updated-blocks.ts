import type { BlockCatalog } from "../blocks/block.ts";

/** A file of blocks an update proposed by the agents changes, and what follows it. */
export interface UpdatedBlocks {
  /** Its path, relative to the root of the test repository. */
  readonly path: string;
  /** The application whose blocks it holds. */
  readonly application: string;
  /** The names of its blocks, in the order of the file. */
  readonly names: readonly string[];
  /** How many files of tests and of journeys use its blocks, each once: each follows the change. */
  readonly tests: number;
}

/**
 * The files of blocks an update changes, each with how many tests use its blocks, read in the catalogue of the blocks.
 *
 * @param files - The files the update changes besides its test.
 * @param catalog - The catalogue of the blocks of the test repository; none before one was read.
 * @returns The files of blocks among them, in their order; none without a catalogue.
 */
export function updatedBlocks(files: readonly string[], catalog: Pick<BlockCatalog, "items"> | undefined): UpdatedBlocks[] {
  return files.flatMap((path) => {
    const blocks = (catalog?.items ?? []).filter((block) => block.path === path);
    if (blocks.length === 0) return [];
    const tests = new Set(blocks.flatMap(({ usedBy }) => [...usedBy.tests, ...usedBy.journeys]));
    return [{ path, application: blocks[0]!.application, names: blocks.map(({ name }) => name), tests: tests.size }];
  });
}
