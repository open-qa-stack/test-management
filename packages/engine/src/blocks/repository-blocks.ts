import {
  blockCatalog,
  blockStates,
  DEFAULT_REPOSITORY,
  stateTitles,
  type BlockCatalog,
  type BlockCatalogStorePort,
  type ConfigurationQueries,
  type ExecutionStorePort,
} from "@open-qa-stack/domain";
import { blockSources } from "@open-qa-stack/tools";

/** What the catalogue of the blocks works with. */
export interface RepositoryBlocksOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, which has no block. */
  readonly repository: string | undefined;
  /** What tells the revision in force of the configuration, which names the folders. */
  readonly configuration: ConfigurationQueries;
  /** Where the executions are kept, with their steps, which tell the state of each block. */
  readonly executions: Pick<ExecutionStorePort, "latestSteps">;
  /** Where the catalogue is kept, as it was last read from the files. */
  readonly catalogs: BlockCatalogStorePort;
  /** The clock that dates a reading of the files. */
  readonly now?: () => Date;
}

/**
 * The operations on the catalogue of the blocks of the test repository: whoever wrote them, each with how it last
 * ended. Whatever shows it — a REST API, a terminal — calls them and holds no rule of its own.
 *
 * @remarks
 * The catalogue is read from the files once, then kept in the database of the instance: a request reads it there.
 * It is read again when the files may have changed — when the instance starts, when an execution is kept, and when a
 * person asks for the test repository to be read again. The compiler of TypeScript reads the blocks; the rules of the
 * catalogue are those of the domain. The state of a block is that of its step in the latest execution kept; a block that
 * bears an identifier keeps it under a new title, through the titles it was kept with before.
 */
export class RepositoryBlocks {
  readonly #options: RepositoryBlocksOptions;

  /** @param options - The test repository, its configuration, and where the executions and the catalogue are kept. */
  constructor(options: RepositoryBlocksOptions) {
    this.#options = options;
  }

  /** @returns The blocks kept, in the order of their files, each with its state, with what keeps some apart; read from the files when none is kept yet. */
  async catalog(): Promise<BlockCatalog> {
    const { catalogs, executions } = this.#options;
    const catalog = (await catalogs.current()) ?? (await this.refresh());
    const titles = await catalogs.titles();
    return { ...catalog, items: blockStates(catalog, await executions.latestSteps(stateTitles(catalog, titles)), titles) };
  }

  /**
   * Reads the blocks from the files as they are now, under the folders the revision in force names, and keeps them in place of the catalogue before.
   *
   * @returns The catalogue read, with when, without the states of its blocks; empty without a repository or a revision in force.
   */
  async refresh(): Promise<BlockCatalog> {
    const { repository, configuration, catalogs, now = () => new Date() } = this.#options;
    const revision = await configuration.inForce();
    let catalog: BlockCatalog = { items: [], anomalies: [], journeys: [] };
    if (repository !== undefined && revision !== undefined) {
      const { appsDir, blocksDir, journeysDir } = { ...DEFAULT_REPOSITORY, ...revision.document.repository };
      const { files, importers, journeys, tests } = await blockSources(repository, { appsDir, blocksDir, journeysDir });
      catalog = blockCatalog(files, importers, journeys, tests);
    }
    const readAt = now().toISOString();
    await catalogs.keep(catalog, readAt);
    return { ...catalog, readAt };
  }
}
