import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from "@nestjs/common";
import { Schedules } from "@open-qa-stack/engine";

/**
 * Starts the scheduler with the API, and stops it with it: the API is the process that launches the tests of the
 * schedules. A database that does not answer does not stop the startup: it is logged, and the schedules wait until the
 * API starts again.
 */
@Injectable()
export class SchedulesLifecycle implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #schedules: Schedules;
  readonly #logger = new Logger("Schedules");

  constructor(schedules: Schedules) {
    this.#schedules = schedules;
  }

  /** Has each active schedule wait for its next occurrence. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.#schedules.start();
    } catch (error) {
      this.#logger.warn(`The schedules are not started, and will be when the API starts again: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Has no schedule launch anything once the API stops. */
  onModuleDestroy(): void {
    this.#schedules.stop();
  }
}
