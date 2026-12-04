import {
  blockCatalog,
  blockStates,
  DEFAULT_REPOSITORY,
  stateTitles,
  type BlockCatalog,
  type ConfigurationQueries,
  type ExecutionStorePort,
} from "@open-qa-stack/domain";
import { blockSources } from "@open-qa-stack/tools";

/**
 * The operation that gives the catalogue of the blocks of the test repository, read from their files as they are now:
 * whoever wrote them, each with how it last ended. Whatever shows it — a REST API, a terminal — calls it and holds no
 * rule of its own.
 *
 * @remarks
 * The files are read at each call, under the folders the revision in force of the configuration names. The compiler
 * of TypeScript reads the blocks; the rules of the catalogue are those of the domain. The state of a block is that of
 * its step in the latest execution the store keeps one of: the steps of an execution are kept with it, and no report
 * is read again.
 */
export class RepositoryBlocks {
  readonly #repository: string | undefined;
  readonly #configuration: ConfigurationQueries;
  readonly #executions: ExecutionStorePort | undefined;

  /**
   * @param repository - Absolute path of the test repository; `undefined` for a host that has none, which has no block.
   * @param configuration - What tells the revision in force of the configuration, which names the folders.
   * @param executions - Where the executions are kept, with their steps, which tell the state of each block; none for blocks without a state.
   */
  constructor(repository: string | undefined, configuration: ConfigurationQueries, executions?: ExecutionStorePort) {
    this.#repository = repository;
    this.#configuration = configuration;
    this.#executions = executions;
  }

  /** @returns The blocks of the repository, in the order of their files, with what keeps some apart; none without a repository or a revision in force. */
  async catalog(): Promise<BlockCatalog> {
    const revision = await this.#configuration.inForce();
    if (this.#repository === undefined || revision === undefined) return { items: [], anomalies: [] };
    const { appsDir, blocksDir, journeysDir } = { ...DEFAULT_REPOSITORY, ...revision.document.repository };
    const { files, importers } = await blockSources(this.#repository, { appsDir, blocksDir, journeysDir });
    const catalog = blockCatalog(files, importers);
    if (this.#executions === undefined) return catalog;
    return { ...catalog, items: blockStates(catalog, await this.#executions.latestSteps(stateTitles(catalog))) };
  }
}
