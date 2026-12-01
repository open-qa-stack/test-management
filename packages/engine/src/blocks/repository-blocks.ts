import { blockCatalog, DEFAULT_REPOSITORY, type BlockCatalog, type ConfigurationQueries } from "@open-qa-stack/domain";
import { blockSources } from "@open-qa-stack/tools";

/**
 * The operation that gives the catalogue of the blocks of the test repository, read from their files as they are now:
 * whoever wrote them. Whatever shows it — a REST API, a terminal — calls it and holds no rule of its own.
 *
 * @remarks
 * Nothing is kept: the files are read at each call, under the folders the revision in force of the configuration
 * names. The compiler of TypeScript reads the blocks; the rules of the catalogue are those of the domain.
 */
export class RepositoryBlocks {
  readonly #repository: string | undefined;
  readonly #configuration: ConfigurationQueries;

  /**
   * @param repository - Absolute path of the test repository; `undefined` for a host that has none, which has no block.
   * @param configuration - What tells the revision in force of the configuration, which names the folders.
   */
  constructor(repository: string | undefined, configuration: ConfigurationQueries) {
    this.#repository = repository;
    this.#configuration = configuration;
  }

  /** @returns The blocks of the repository, in the order of their files, with what keeps some apart; none without a repository or a revision in force. */
  async catalog(): Promise<BlockCatalog> {
    const revision = await this.#configuration.inForce();
    if (this.#repository === undefined || revision === undefined) return { items: [], anomalies: [] };
    const { appsDir, blocksDir, journeysDir } = { ...DEFAULT_REPOSITORY, ...revision.document.repository };
    const { files, importers } = await blockSources(this.#repository, { appsDir, blocksDir, journeysDir });
    return blockCatalog(files, importers);
  }
}
