import type { BlockCatalog, BlockCatalogStorePort } from "@open-qa-stack/domain";

/** The catalogue of the blocks kept in memory, by the rule of the port. */
export class MemoryBlockCatalogStore implements BlockCatalogStorePort {
  #catalog: BlockCatalog | undefined;
  readonly #titles = new Map<string, Set<string>>();

  /** When the catalogue kept was read. */
  get readAt(): string | undefined {
    return this.#catalog?.readAt;
  }

  current(): Promise<BlockCatalog | undefined> {
    return Promise.resolve(this.#catalog);
  }

  titles(): Promise<ReadonlyMap<string, readonly string[]>> {
    return Promise.resolve(new Map([...this.#titles].map(([id, titles]) => [id, [...titles]])));
  }

  keep(catalog: BlockCatalog, readAt: string): Promise<void> {
    this.#catalog = { items: catalog.items, anomalies: catalog.anomalies, journeys: catalog.journeys, readAt };
    for (const { id, title } of catalog.items) if (id !== undefined) this.#titles.set(id, new Set([...(this.#titles.get(id) ?? []), title]));
    return Promise.resolve();
  }
}
