import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import type { BlockCatalog } from "@open-qa-stack/domain";
import type { RepositoryBlocks } from "@open-qa-stack/engine";
import { BlocksLifecycle } from "../src/blocks/blocks-lifecycle.ts";
import { CapturedLogger } from "./support/captured-logger.ts";

/** What the lifecycle logged at the startup of the API, over a catalogue read again as a test says. */
async function started(refresh: () => Promise<BlockCatalog>): Promise<string[]> {
  const logger = new CapturedLogger();
  Logger.overrideLogger(logger);
  try {
    await new BlocksLifecycle({ refresh } as unknown as RepositoryBlocks).onApplicationBootstrap();
  } finally {
    Logger.overrideLogger(false);
  }
  return logger.lines.map((line) => line.replace(/ Blocks$/, ""));
}

describe("the catalogue of the blocks, read again when the API starts", () => {
  it("is read without a word, and does not stop the startup when it cannot be: it is logged", async () => {
    assert.deepEqual(await started(async () => ({ items: [], anomalies: [], journeys: [] })), []);
    assert.deepEqual(await started(() => Promise.reject(new Error("The database is unreachable."))), [
      "warn The catalogue of the blocks is not read again: The database is unreachable.",
    ]);
    assert.deepEqual(await started(() => Promise.reject("lost")), ["warn The catalogue of the blocks is not read again: lost"]);
  });
});
