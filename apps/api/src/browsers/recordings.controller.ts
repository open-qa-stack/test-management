import { BadRequestException, Body, Controller, Delete, Get, Header, Param, Post, Put, StreamableFile } from "@nestjs/common";
import { RecordingBlocks, SharedBrowsers } from "@open-qa-stack/engine";
import { isRecord } from "@open-qa-stack/domain";
import { stepMarkOf, type Block, type Recording, type RecordingSummary } from "@open-qa-stack/domain/sessions";

/** Why a mark is refused. */
const MARK = 'A mark is { "kind": "varied" }, or { "kind": "secret", "variable": … } with a variable written in capitals, digits and _, from a capital.';

/** @returns The number of a step, from 1, as the path gives it. */
function stepNumberOf(step: string): number {
  if (!/^[1-9]\d{0,3}$/.test(step)) throw new BadRequestException("number is the number of a step of the recording, from 1.");
  return Number(step);
}

/**
 * `GET /recordings`, `GET /recordings/:id`, `PUT` and `DELETE /recordings/:id/steps/:number/marking`,
 * `DELETE /recordings/:id/steps/:number`, `POST /recordings/:id/block` and `GET /recordings/:id/trace`: the navigations a person recorded on a browser of the
 * instance, said in HTTP.
 */
@Controller("recordings")
export class RecordingsController {
  readonly #browsers: SharedBrowsers;
  readonly #blocks: RecordingBlocks;

  constructor(browsers: SharedBrowsers, blocks: RecordingBlocks) {
    this.#browsers = browsers;
    this.#blocks = blocks;
  }

  /** @returns The recordings kept, the latest started first, without their steps, which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  list(): Promise<RecordingSummary[]> {
    return this.#browsers.recordings();
  }

  /** @returns The recording, with its steps and the code a test writes for each. */
  @Get(":id")
  @Header("Cache-Control", "no-store")
  one(@Param("id") id: string): Promise<Recording> {
    return this.#browsers.recording(id);
  }

  /** @returns The recording once the value of the step is marked: a secret a variable gives, or data the tests vary. */
  @Put(":id/steps/:number/marking")
  @Header("Cache-Control", "no-store")
  mark(@Param("id") id: string, @Param("number") number: string, @Body() body: unknown): Promise<Recording> {
    const step = stepNumberOf(number);
    const mark = stepMarkOf(body);
    if (mark === undefined) throw new BadRequestException(MARK);
    return this.#browsers.markStep(id, step, mark);
  }

  /** @returns The recording once the mark of the step is taken away. */
  @Delete(":id/steps/:number/marking")
  @Header("Cache-Control", "no-store")
  unmark(@Param("id") id: string, @Param("number") number: string): Promise<Recording> {
    return this.#browsers.markStep(id, stepNumberOf(number));
  }

  /** @returns The recording once the step is cut out of it, the next ones moved up a number. */
  @Delete(":id/steps/:number")
  @Header("Cache-Control", "no-store")
  cut(@Param("id") id: string, @Param("number") number: string): Promise<Recording> {
    return this.#browsers.cutStep(id, stepNumberOf(number));
  }

  /** @returns The block made of the recording, written to the test repository and committed, as the catalogue gives it. */
  @Post(":id/block")
  @Header("Cache-Control", "no-store")
  block(@Param("id") id: string, @Body() body: unknown): Promise<Block> {
    const title = isRecord(body) ? body["title"] : undefined;
    if (typeof title !== "string") throw new BadRequestException('A block is asked as { "title": … }, the title of its step.');
    return this.#blocks.make(id, title);
  }

  /** @returns The Playwright trace of the recording, as an archive the trace viewer of Playwright opens. */
  @Get(":id/trace")
  @Header("Cache-Control", "no-store")
  async trace(@Param("id") id: string): Promise<StreamableFile> {
    return new StreamableFile(await this.#browsers.trace(id), { type: "application/zip" });
  }
}
