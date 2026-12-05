import { BadRequestException, Controller, Get, Header, Query } from "@nestjs/common";
import { JourneyReadings, RepositoryBlocks } from "@open-qa-stack/engine";
import type { BlockCatalog, JourneyReading } from "@open-qa-stack/domain/sessions";

/** `GET /blocks` and `GET /blocks/journey`: the catalogue of the blocks of the test repository, and a journey that chains them, said in HTTP. */
@Controller("blocks")
export class BlocksController {
  readonly #blocks: RepositoryBlocks;
  readonly #journeys: JourneyReadings;

  constructor(blocks: RepositoryBlocks, journeys: JourneyReadings) {
    this.#blocks = blocks;
    this.#journeys = journeys;
  }

  /** @returns The journey of the path, its chain with how its latest passage went, and the applications it goes through, which no cache may keep. */
  @Get("journey")
  @Header("Cache-Control", "no-store")
  journey(@Query("path") path: unknown): Promise<JourneyReading> {
    if (typeof path !== "string" || path === "") throw new BadRequestException("path is the path of a journey, relative to the root of the test repository.");
    return this.#journeys.read(path);
  }

  /** @returns The blocks of the catalogue kept, each with how it last ended, with what keeps some apart, which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  catalog(): Promise<BlockCatalog> {
    return this.#blocks.catalog();
  }
}
