import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import { ReviewRefusedError, type DesignedProposal } from "@open-qa-stack/domain";
import type { DesignedTests } from "@open-qa-stack/engine";
import { ReviewsLifecycle } from "../src/reviews/reviews-lifecycle.ts";
import { CapturedLogger } from "./support/captured-logger.ts";
import { expectedProblem } from "../src/problems/expected-problem.ts";
import { problemOf } from "../src/problems/problem-kinds.ts";

describe("a decision of the review the repository cannot take now", () => {
  it("is told review_refused, with what to do", () => {
    const why = "A session runs or waits in the test repository: validate the test once it ended.";
    assert.deepEqual(expectedProblem(new ReviewRefusedError(why)), { ...problemOf("review_refused", why), status: 409 });
  });
});

/** What the lifecycle logged at the startup of the API, over the tests of the designs read again as a test says. */
async function started(refresh: () => Promise<readonly DesignedProposal[]>): Promise<string[]> {
  const logger = new CapturedLogger();
  Logger.overrideLogger(logger);
  try {
    await new ReviewsLifecycle({ refresh } as unknown as DesignedTests).onApplicationBootstrap();
  } finally {
    Logger.overrideLogger(false);
  }
  return logger.lines.map((line) => line.replace(/ Reviews$/, ""));
}

describe("the tests the designs wrote, read again when the API starts", () => {
  it("are read without a word, and do not stop the startup when they cannot be: it is logged", async () => {
    assert.deepEqual(await started(async () => []), []);
    assert.deepEqual(await started(() => Promise.reject(new Error("The database is unreachable."))), [
      "warn The tests the designs wrote are not read again: The database is unreachable.",
    ]);
    assert.deepEqual(await started(() => Promise.reject("lost")), ["warn The tests the designs wrote are not read again: lost"]);
  });
});
