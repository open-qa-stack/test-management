import type { BlockCatalog } from "./block.ts";

/** The port of the store of the catalogue of the blocks: the catalogue as it was last read from the files of the test repository. */
export interface BlockCatalogStorePort {
  /** @returns The catalogue last kept, without the states of its blocks; `undefined` before one is kept. */
  current(): Promise<BlockCatalog | undefined>;

  /**
   * Keeps the catalogue in place of the one before.
   *
   * @param catalog - The catalogue, as read from the files, without the states of its blocks.
   * @param readAt - When it was read, as an ISO 8601 date.
   */
  keep(catalog: BlockCatalog, readAt: string): Promise<void>;
}
