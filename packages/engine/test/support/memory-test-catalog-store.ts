import type { RepositoryTestList, TestCatalog, TestCatalogStorePort, TestSource } from "@open-qa-stack/domain";

/** The catalogue of the tests kept in memory, by the rule of the port. */
export class MemoryTestCatalogStore implements TestCatalogStorePort {
  #catalog: TestCatalog | undefined;
  /** When the catalogue kept was read. */
  readAt: string | undefined;

  current(): Promise<RepositoryTestList | undefined> {
    if (this.#catalog === undefined) return Promise.resolve(undefined);
    const { items, anomalies } = this.#catalog;
    return Promise.resolve({ items, anomalies });
  }

  source(path: string): Promise<TestSource | undefined> {
    return Promise.resolve(this.#catalog?.sources.find((source) => source.path === path));
  }

  keep(catalog: TestCatalog, readAt: string): Promise<void> {
    this.#catalog = catalog;
    this.readAt = readAt;
    return Promise.resolve();
  }
}
