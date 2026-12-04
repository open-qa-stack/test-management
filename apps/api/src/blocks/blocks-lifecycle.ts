import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { RepositoryBlocks } from "@open-qa-stack/engine";

/**
 * Reads the catalogue of the blocks of the test repository again when the API starts, for files changed while it was
 * stopped: a database that does not answer, or files that cannot be read, do not stop the startup and are logged.
 */
@Injectable()
export class BlocksLifecycle implements OnApplicationBootstrap {
  readonly #blocks: RepositoryBlocks;
  readonly #logger = new Logger("Blocks");

  constructor(blocks: RepositoryBlocks) {
    this.#blocks = blocks;
  }

  /** Reads the catalogue again. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.#blocks.refresh();
    } catch (error) {
      this.#logger.warn(`The catalogue of the blocks is not read again: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
