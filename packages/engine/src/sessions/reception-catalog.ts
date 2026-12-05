import type { ReceptionCatalog } from "@open-qa-stack/agents";
import type { TestCatalogStorePort } from "@open-qa-stack/domain";

/**
 * The tests the receptionist of a session reads, as the instance keeps them: none while the repository was never read.
 *
 * @param catalogs - The store of the catalogue of the tests.
 * @returns Where the receptionist reads them.
 */
export function receptionCatalog(catalogs: Pick<TestCatalogStorePort, "current" | "source">): ReceptionCatalog {
  return {
    tests: async () => (await catalogs.current())?.items ?? [],
    source: async (path) => (await catalogs.source(path))?.content,
  };
}
