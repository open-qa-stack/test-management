import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  FAILURE_QUALIFICATIONS,
  MAX_QUALIFICATION_COMMENT,
  MAX_READING_CAUSE,
  MAX_READING_SOURCES,
  MAX_READING_TEXT,
  failureReadingOf,
  isFailureReading,
  qualificationDraftOf,
} from "../src/index.ts";

/** A reading as the analyst gives it, with what a case changes of it. */
const given = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  qualification: "flaky_test",
  confidence: 0.6,
  sources: [{ kind: "history", reference: " 3 failures in the last 10 runs " }],
  text: " It failed then passed on the same code. ",
  ...changes,
});

describe("a reading of a failed test, as the analyst gives it", () => {
  it("is kept with each qualification it knows, its texts trimmed, and its cause when several tests share it", () => {
    for (const qualification of FAILURE_QUALIFICATIONS)
      assert.deepEqual(failureReadingOf(given({ qualification })), {
        qualification,
        confidence: 0.6,
        sources: [{ kind: "history", reference: "3 failures in the last 10 runs" }],
        text: "It failed then passed on the same code.",
      });
    assert.equal((failureReadingOf(given({ cause: " Button renamed " })) as { cause: string }).cause, "Button renamed");
    for (const confidence of [0, 1]) assert.equal(typeof failureReadingOf(given({ confidence })), "object");
  });

  it("is refused, with what to give, for a qualification it does not know, a confidence out of 0 to 1, no source, or a text, a source or a cause out of bounds", () => {
    const refusals: [unknown, RegExp][] = [
      ["a text", /^A reading is \{/],
      [given({ qualification: "broken" }), /^The qualification of a reading is one of probable_regression, flaky_test/],
      [given({ confidence: 1.2 }), /^The confidence of a reading is a number from 0 to 1\.$/],
      [given({ confidence: -0.1 }), /from 0 to 1/],
      [given({ confidence: "0.5" }), /from 0 to 1/],
      [given({ confidence: Number.NaN }), /from 0 to 1/],
      [given({ sources: [] }), /no reading without a source\.$/],
      [given({ sources: "history" }), /no reading without a source/],
      [given({ sources: [{ kind: "rumour", reference: "x" }] }), /no reading without a source/],
      [given({ sources: [{ kind: "code", reference: " " }] }), /no reading without a source/],
      [given({ sources: ["code"] }), /no reading without a source/],
      [given({ sources: Array.from({ length: MAX_READING_SOURCES + 1 }, () => ({ kind: "code", reference: "a.ts:1" })) }), /1 to 5 sources/],
      [given({ text: "" }), /^The text of a reading is 1 to 600 characters\.$/],
      [given({ text: "x".repeat(MAX_READING_TEXT + 1) }), /1 to 600 characters/],
      [given({ cause: "" }), /^The cause of a reading, when several tests fail for it, is 1 to 120 characters\.$/],
      [given({ cause: "x".repeat(MAX_READING_CAUSE + 1) }), /1 to 120 characters/],
    ];
    for (const [value, refusal] of refusals) assert.match(failureReadingOf(value) as string, refusal, JSON.stringify(value));
  });

  it("is told from why the analyst gave none", () => {
    const reading = failureReadingOf(given()) as Exclude<ReturnType<typeof failureReadingOf>, string>;
    assert.deepEqual([isFailureReading(reading), isFailureReading({ unavailable: "The model did not answer." })], [true, false]);
  });
});

describe("what a person asks to qualify", () => {
  it("is read with its texts trimmed, its comment when they give one", () => {
    assert.deepEqual(qualificationDraftOf({ path: " a.spec.ts ", title: " Search ", qualification: "missing_data" }), {
      path: "a.spec.ts",
      title: "Search",
      qualification: "missing_data",
    });
    assert.deepEqual(qualificationDraftOf({ path: "a.spec.ts", title: "Search", qualification: "missing_data", comment: " No customer. " }), {
      path: "a.spec.ts",
      title: "Search",
      qualification: "missing_data",
      comment: "No customer.",
    });
  });

  it("is refused, with what to give, without a test, with a qualification it does not know, or a comment out of bounds", () => {
    const refusals: [unknown, RegExp][] = [
      [null, /^A qualification is \{/],
      [{ title: "Search", qualification: "flaky_test" }, /^A qualification names the failed test by its path and its title\.$/],
      [{ path: "a.spec.ts", title: " ", qualification: "flaky_test" }, /by its path and its title/],
      [{ path: "a.spec.ts", title: "Search", qualification: "fine" }, /^A failure is qualified as one of probable_regression, flaky_test/],
      [{ path: "a.spec.ts", title: "Search", qualification: "flaky_test", comment: "" }, /^The comment of a qualification is 1 to 600 characters\.$/],
      [{ path: "a.spec.ts", title: "Search", qualification: "flaky_test", comment: "x".repeat(MAX_QUALIFICATION_COMMENT + 1) }, /1 to 600/],
    ];
    for (const [value, refusal] of refusals) assert.match(qualificationDraftOf(value) as string, refusal, JSON.stringify(value));
  });
});
