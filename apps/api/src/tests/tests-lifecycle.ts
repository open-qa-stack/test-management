import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { RepositoryTests } from "@open-qa-stack/engine";

/**
 * Reads the tests of the test repository again when the API starts, for files changed while it was stopped: a database
 * that does not answer, or files that cannot be read, do not stop the startup and are logged.
 */
@Injectable()
export class TestsLifecycle implements OnApplicationBootstrap {
  readonly #tests: RepositoryTests;
  readonly #logger = new Logger("Tests");

  constructor(tests: RepositoryTests) {
    this.#tests = tests;
  }

  /** Reads the tests again. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.#tests.refresh();
    } catch (error) {
      this.#logger.warn(`The tests are not read again: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
