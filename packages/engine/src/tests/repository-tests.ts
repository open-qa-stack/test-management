import { existingTests, type ExistingTest } from "@open-qa-stack/agents";
import {
  testFolders,
  testFacets,
  testIdOf,
  type ConfigurationQueries,
  type RepositoryTest,
  type RepositoryTestAnomaly,
  type RepositoryTestList,
  type TestCatalog,
  type TestCatalogStorePort,
  type TestSource,
  type TestStorePort,
} from "@open-qa-stack/domain";
import { declaredTests } from "@open-qa-stack/tools";

/** What the tests of the repository work with. */
export interface RepositoryTestsOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, which lists none. */
  readonly repository: string | undefined;
  /** What tells the revision in force of the configuration, which names the folder of the applications. */
  readonly configuration: ConfigurationQueries;
  /** What keeps the tests under their identifiers, with their history. */
  readonly identities: TestStorePort;
  /** Where the catalogue of the tests is kept, as it was last read from the files. */
  readonly catalogs: TestCatalogStorePort;
  /** The clock that dates a reading of the files. */
  readonly now?: () => Date;
}

/**
 * The operation that lists the tests of the test repository: whoever wrote them, a design or a person. Whatever shows
 * them — a REST API, a terminal — calls it and holds no rule of its own.
 *
 * @remarks
 * The tests are read from their files once, under the folder of the applications of the revision in force of the
 * configuration, then kept in the database of the instance with the text of their files: a request reads them there.
 * They are read again when the files may have changed — when the instance starts, when a session ends, when a person
 * changes a test or validates one, and when a person asks for the test repository to be read again. Each test of a
 * file is listed by its titles, as the runner reports it: a file of several tests gives several. What a test is,
 * beyond its file, its title and its steps, is what its tags say of it.
 *
 * A test that bears an identifier, its tag `@oqas-id-…`, is kept under it where the repository tells it is: one renamed
 * or moved since, by a person or by the console, keeps its history. An identifier two tests bear, such as that of a
 * test copied whole, names neither: each keeps the history of its place, and nothing follows either.
 */
export class RepositoryTests {
  readonly #options: RepositoryTestsOptions;

  /** @param options - The test repository, its configuration, and where the tests and their identifiers are kept. */
  constructor(options: RepositoryTestsOptions) {
    this.#options = options;
  }

  /** @returns The tests of the repository, in the order of their paths, then of their files; none without a repository or a revision in force. */
  async list(): Promise<RepositoryTest[]> {
    return [...(await this.listed()).items];
  }

  /**
   * @returns The tests kept, in the order of their paths, then of their files, with what keeps some files from being
   * listed as they are: a title two of their tests share, or a syntax error; read from the files when none is kept yet.
   */
  async listed(): Promise<RepositoryTestList> {
    const kept = await this.#options.catalogs.current();
    if (kept !== undefined) return kept;
    const { items, anomalies } = await this.refresh();
    return { items, anomalies };
  }

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @returns The file with its text as it was last read; `undefined` for a path the tests are not listed from.
   */
  async source(path: string): Promise<TestSource | undefined> {
    const { catalogs } = this.#options;
    if ((await catalogs.current()) === undefined) await this.refresh();
    return catalogs.source(path);
  }

  /**
   * Reads the tests from their files as they are now, keeps them in place of those before, and keeps each under its
   * identifier. A file whose tests cannot be read, or which names none by a plain title, is listed whole, under its
   * path, as before it was read test by test.
   *
   * @returns The tests read, with the files they were read from; none without a repository or a revision in force.
   */
  async refresh(): Promise<TestCatalog> {
    const { repository, configuration, identities, catalogs, now = () => new Date() } = this.#options;
    const revision = await configuration.inForce();
    const files = repository === undefined || revision === undefined ? [] : await existingTests(repository, testFolders(revision.document.repository));
    const items: RepositoryTest[] = [];
    const anomalies: RepositoryTestAnomaly[] = [];
    for (const file of files) {
      const { tests, duplicates, unreadable } = await declaredTests(file.content);
      if (unreadable) anomalies.push({ kind: "unreadable", path: file.path });
      anomalies.push(...duplicates.map((title) => ({ kind: "duplicate" as const, path: file.path, title })));
      if (tests.length === 0) items.push(listed(file, file.title, file.steps, file.tags));
      else items.push(...tests.map((test) => listed(file, test.title, test.steps, test.tags, test.requests)));
    }
    const borne = items.flatMap(({ id }) => (id === undefined ? [] : [id]));
    const unique = items.filter(({ id }) => id !== undefined && borne.indexOf(id) === borne.lastIndexOf(id));
    await identities.identify(unique.map(({ id, path, title }) => ({ id: id!, path, title })));
    const catalog = { items, anomalies, sources: files.map(({ path, content }) => ({ path, content })) };
    await catalogs.keep(catalog, now().toISOString());
    return catalog;
  }
}

/** A test of a file, as the list gives it: the calls of an API of its steps when one makes some. */
function listed(
  { path }: ExistingTest,
  title: string,
  steps: readonly string[],
  tags: readonly string[],
  requests: readonly (readonly string[])[] = [],
): RepositoryTest {
  const id = testIdOf(tags);
  const calling = requests.some((calls) => calls.length > 0);
  return { path, title, ...(id === undefined ? {} : { id }), steps, ...(calling ? { requests } : {}), tags, ...testFacets(tags) };
}
