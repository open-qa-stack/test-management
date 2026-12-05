import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "vitest";
import type { Block, ProposedTest, TestRunner } from "@open-qa-stack/domain";
import { replayBlocks } from "../src/designer/block-replay.ts";

const STARTED = "2026-12-05T10:00:00.000Z";
const QUOTES = "apps/shop/blocks/quotes.ts";

/** A block of the file given, used by the tests and journeys given. */
const block = (path: string, name: string, tests: string[], journeys: string[] = []): Block => ({
  application: "shop",
  name,
  title: name,
  signature: "() => Promise<void>",
  inputs: [],
  path,
  code: "",
  usedBy: { tests, journeys },
});

let root: string;
let ran: ProposedTest[];
/** A runner that fails the tests whose text says so, at their second step, and cannot run one that says it. */
const runner: TestRunner = {
  run: async (test) => {
    ran.push(test);
    if (test.content.includes("broken")) return { startedAt: STARTED, tests: [], error: "The runner stopped." };
    const failing = test.content.includes("fails");
    return {
      startedAt: STARTED,
      tests: [
        {
          id: test.path,
          verdict: failing ? "failed" : "passed",
          reason: failing ? "Error" : "Every attempt passed.",
          ...(failing ? { failedStep: "2. Answer" } : {}),
        },
      ],
    };
  },
};

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "oqas-replay-"));
  ran = [];
  for (const [path, content] of [
    ["apps/shop/tests/a.spec.ts", "a"],
    ["apps/shop/tests/b.spec.ts", "b fails"],
    ["journeys/shop/c.spec.ts", "c broken"],
    ["apps/shop/tests/other.spec.ts", "other"],
  ] as const) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the tests that run again after a block changed", () => {
  it("are those that use a block of the files changed, each once, and no other, each with its verdict", async () => {
    const base = [
      block(QUOTES, "openQuote", ["apps/shop/tests/a.spec.ts", "apps/shop/tests/b.spec.ts"], ["journeys/shop/c.spec.ts"]),
      block(QUOTES, "answerQuote", ["apps/shop/tests/b.spec.ts"]),
      block("apps/shop/blocks/other.ts", "other", ["apps/shop/tests/other.spec.ts"]),
    ];
    const replay = await replayBlocks(runner, root, [QUOTES], base, []);
    assert.deepEqual(replay, {
      blocks: [QUOTES],
      tests: [
        { path: "apps/shop/tests/a.spec.ts", verdict: "passed" },
        { path: "apps/shop/tests/b.spec.ts", verdict: "failed", failedStep: "2. Answer" },
        { path: "journeys/shop/c.spec.ts", verdict: "failed" },
      ],
    });
    assert.deepEqual(
      ran.map(({ path, replaces }) => [path, replaces]),
      [
        ["apps/shop/tests/a.spec.ts", true],
        ["apps/shop/tests/b.spec.ts", true],
        ["journeys/shop/c.spec.ts", true],
      ],
    );
  });

  it("runs a test the design rewrote with its new text, and leaves out one gone since the catalogue was read", async () => {
    const base = [block(QUOTES, "openQuote", ["apps/shop/tests/b.spec.ts", "apps/shop/tests/gone.spec.ts"])];
    const replay = await replayBlocks(runner, root, [QUOTES], base, [{ path: "apps/shop/tests/b.spec.ts", content: "b repaired" }]);
    assert.deepEqual(replay?.tests, [{ path: "apps/shop/tests/b.spec.ts", verdict: "passed" }]);
    assert.deepEqual(
      ran.map(({ content }) => content),
      ["b repaired"],
    );
  });

  it("is none when the design changed no file of blocks", async () => {
    assert.equal(await replayBlocks(runner, root, [], [block(QUOTES, "openQuote", ["apps/shop/tests/a.spec.ts"])], []), undefined);
    assert.deepEqual(ran, []);
  });
});
