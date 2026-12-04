import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { DesignedTests } from "@open-qa-stack/engine";

/**
 * Reads the tests the designs wrote again when the API starts, for designs written while it was stopped: a database
 * that does not answer, or a repository that cannot be read, do not stop the startup and are logged.
 */
@Injectable()
export class ReviewsLifecycle implements OnApplicationBootstrap {
  readonly #designs: DesignedTests;
  readonly #logger = new Logger("Reviews");

  constructor(designs: DesignedTests) {
    this.#designs = designs;
  }

  /** Reads the tests the designs wrote again. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.#designs.refresh();
    } catch (error) {
      this.#logger.warn(`The tests the designs wrote are not read again: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
