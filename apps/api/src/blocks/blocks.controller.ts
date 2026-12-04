import { Controller, Get, Header } from "@nestjs/common";
import { RepositoryBlocks } from "@open-qa-stack/engine";
import type { BlockCatalog } from "@open-qa-stack/domain/sessions";

/** `GET /blocks`: the catalogue of the blocks of the test repository, said in HTTP. */
@Controller("blocks")
export class BlocksController {
  readonly #blocks: RepositoryBlocks;

  constructor(blocks: RepositoryBlocks) {
    this.#blocks = blocks;
  }

  /** @returns The blocks of the catalogue kept, each with how it last ended, with what keeps some apart, which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  catalog(): Promise<BlockCatalog> {
    return this.#blocks.catalog();
  }
}
