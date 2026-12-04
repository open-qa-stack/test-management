import { Controller, HttpCode, Post } from "@nestjs/common";
import { RepositorySync } from "@open-qa-stack/engine";
import type { RepositorySyncReport } from "@open-qa-stack/domain/sessions";

/** `POST /repository/sync`: the resynchronisation of the test repository into the database of the instance, said in HTTP. */
@Controller("repository")
export class RepositorySyncController {
  readonly #sync: RepositorySync;

  constructor(sync: RepositorySync) {
    this.#sync = sync;
  }

  /** @returns How many runs were taken, how many executions gained their steps, and how many blocks the catalogue holds. */
  @Post("sync")
  @HttpCode(200)
  sync(): Promise<RepositorySyncReport> {
    return this.#sync.sync();
  }
}
