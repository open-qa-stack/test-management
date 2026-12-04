import type { BlockCatalog, BlockCatalogStorePort } from "@open-qa-stack/domain";

/** The catalogue of the blocks kept in memory, by the rule of the port. */
export class MemoryBlockCatalogStore implements BlockCatalogStorePort {
  #catalog: BlockCatalog | undefined;
  /** When the catalogue kept was read. */
  readAt: string | undefined;

  current(): Promise<BlockCatalog | undefined> {
    return Promise.resolve(this.#catalog);
  }

  keep(catalog: BlockCatalog, readAt: string): Promise<void> {
    this.#catalog = catalog;
    this.readAt = readAt;
    return Promise.resolve();
  }
}
