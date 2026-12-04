import { Controller, Get, Header, Param, StreamableFile } from "@nestjs/common";
import { SharedBrowsers } from "@open-qa-stack/engine";
import type { Recording, RecordingSummary } from "@open-qa-stack/domain/sessions";

/**
 * `GET /recordings`, `GET /recordings/:id` and `GET /recordings/:id/trace`: the navigations a person recorded on a
 * browser of the instance, said in HTTP.
 */
@Controller("recordings")
export class RecordingsController {
  readonly #browsers: SharedBrowsers;

  constructor(browsers: SharedBrowsers) {
    this.#browsers = browsers;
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

  /** @returns The Playwright trace of the recording, as an archive the trace viewer of Playwright opens. */
  @Get(":id/trace")
  @Header("Cache-Control", "no-store")
  async trace(@Param("id") id: string): Promise<StreamableFile> {
    return new StreamableFile(await this.#browsers.trace(id), { type: "application/zip" });
  }
}
