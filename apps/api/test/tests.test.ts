import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import type { TestCatalog } from "@open-qa-stack/domain";
import type { RepositoryTests } from "@open-qa-stack/engine";
import { TestsLifecycle } from "../src/tests/tests-lifecycle.ts";
import { CapturedLogger } from "./support/captured-logger.ts";

/** What the lifecycle logged at the startup of the API, over tests read again as a test says. */
async function started(refresh: () => Promise<TestCatalog>): Promise<string[]> {
  const logger = new CapturedLogger();
  Logger.overrideLogger(logger);
  try {
    await new TestsLifecycle({ refresh } as unknown as RepositoryTests).onApplicationBootstrap();
  } finally {
    Logger.overrideLogger(false);
  }
  return logger.lines.map((line) => line.replace(/ Tests$/, ""));
}

describe("the tests of the repository, read again when the API starts", () => {
  it("are read without a word, and do not stop the startup when they cannot be: it is logged", async () => {
    assert.deepEqual(await started(async () => ({ items: [], anomalies: [], sources: [] })), []);
    assert.deepEqual(await started(() => Promise.reject(new Error("The database is unreachable."))), [
      "warn The tests are not read again: The database is unreachable.",
    ]);
    assert.deepEqual(await started(() => Promise.reject("lost")), ["warn The tests are not read again: lost"]);
  });
});
