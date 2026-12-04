import type { BlockCatalog, BlockCatalogStorePort } from "@open-qa-stack/domain";

/** The catalogue of the blocks kept in memory, by the rule of the port. */
export class MemoryBlockCatalogStore implements BlockCatalogStorePort {
  #catalog: BlockCatalog | undefined;
  readonly #titles = new Map<string, Set<string>>();
  /** When the catalogue kept was read. */
  readAt: string | undefined;

  current(): Promise<BlockCatalog | undefined> {
    return Promise.resolve(this.#catalog);
  }

  titles(): Promise<ReadonlyMap<string, readonly string[]>> {
    return Promise.resolve(new Map([...this.#titles].map(([id, titles]) => [id, [...titles]])));
  }

  keep(catalog: BlockCatalog, readAt: string): Promise<void> {
    this.#catalog = catalog;
    for (const { id, title } of catalog.items) if (id !== undefined) this.#titles.set(id, new Set([...(this.#titles.get(id) ?? []), title]));
    this.readAt = readAt;
    return Promise.resolve();
  }
}
