import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Block, TestRunner } from "@open-qa-stack/domain";
import type { BlockReplay } from "./design-state.ts";
import { verdictOf } from "./test-proposals.ts";

/** A test a design kept, with the text it was given. */
interface KeptText {
  readonly path: string;
  readonly content: string;
}

/**
 * Runs again, with no agent, every test that uses a block of the files of blocks a design changed: each follows the
 * change, and the person who reviews it reads how each went.
 *
 * @param runner - What runs a test file against the application.
 * @param root - Absolute path of the test repository, whose files hold the blocks changed.
 * @param changed - The paths of the files of blocks the design changed.
 * @param base - The blocks of the repository when the design started, which tell the tests that use each.
 * @param kept - The tests the design kept: a test it rewrote runs with its new text.
 * @returns The files changed, and each test that uses their blocks, files of tests then of journeys, each once, with its
 *   verdict; none when the design changed no file of blocks.
 */
export async function replayBlocks(
  runner: TestRunner,
  root: string,
  changed: readonly string[],
  base: readonly Block[],
  kept: readonly KeptText[],
): Promise<BlockReplay | undefined> {
  if (changed.length === 0) return undefined;
  const users = base.filter((block) => changed.includes(block.path)).flatMap(({ usedBy }) => [...usedBy.tests, ...usedBy.journeys]);
  const tests = [];
  for (const path of new Set(users)) {
    const content = kept.find((test) => test.path === path)?.content ?? (await readFile(join(root, path), "utf8").catch(() => undefined));
    // A test gone since the catalogue was read has nothing to run.
    if (content === undefined) continue;
    const trial = await runner.run({ path, content, replaces: true });
    const failed = trial.tests.find((test) => test.verdict !== "passed");
    tests.push({
      path,
      verdict: trial.error === undefined ? verdictOf(trial) : ("failed" as const),
      ...(failed?.failedStep === undefined ? {} : { failedStep: failed.failedStep }),
    });
  }
  return { blocks: [...changed], tests };
}
