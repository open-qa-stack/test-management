import type { RepositoryTestList } from "./repository-test.ts";
import type { TestSource } from "./test-change.ts";

/** The tests of the test repository as they were last read from its files, with the text of each file they were read from. */
export interface TestCatalog extends RepositoryTestList {
  /** The files of tests, each with its text. */
  readonly sources: readonly TestSource[];
}

/** The port of the store of the catalogue of the tests: the tests as they were last read from the files of the test repository. */
export interface TestCatalogStorePort {
  /** @returns The tests last kept, with what kept some files from being listed; `undefined` before any is kept. */
  current(): Promise<RepositoryTestList | undefined>;

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @returns The file with its text as it was last read; `undefined` for a file the catalogue kept does not hold.
   */
  source(path: string): Promise<TestSource | undefined>;

  /**
   * Keeps the catalogue in place of the one before, files included.
   *
   * @param catalog - The tests and the files they were read from.
   * @param readAt - When they were read, as an ISO 8601 date.
   */
  keep(catalog: TestCatalog, readAt: string): Promise<void>;
}
