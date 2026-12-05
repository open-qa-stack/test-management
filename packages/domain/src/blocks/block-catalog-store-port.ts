import type { BlockCatalog } from "./block.ts";

/** The port of the store of the catalogue of the blocks: the catalogue as it was last read from the files of the test repository. */
export interface BlockCatalogStorePort {
  /** @returns The catalogue last kept, with when it was read, without the states of its blocks; `undefined` before one is kept. */
  current(): Promise<BlockCatalog | undefined>;

  /** @returns Each title the blocks of each identifier were kept with, by identifier, the current one included. */
  titles(): Promise<ReadonlyMap<string, readonly string[]>>;

  /**
   * Keeps the catalogue in place of the one before, and the title of each block of an identifier with those it was
   * kept with before.
   *
   * @param catalog - The catalogue, as read from the files, without the states of its blocks.
   * @param readAt - When it was read, as an ISO 8601 date.
   */
  keep(catalog: BlockCatalog, readAt: string): Promise<void>;
}
