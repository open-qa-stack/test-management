import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExecutionStorePort, RepositorySyncReport } from "@open-qa-stack/domain";
import type { RepositoryBlocks } from "../blocks/repository-blocks.ts";
import type { PastRuns } from "../executions/past-runs.ts";
import type { DesignedTests } from "../reviews/designed-tests.ts";
import type { RepositoryTests } from "../tests/repository-tests.ts";
import { readReport } from "../executions/report-reading.ts";

/** What the resynchronisation of the test repository works with. */
export interface RepositorySyncOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, whose executions have no report to read. */
  readonly repository: string | undefined;
  /** Where the executions are kept, with what their report tells. */
  readonly executions: Pick<ExecutionStorePort, "unread" | "keepReading">;
  /** The runs of the repository the instance did not keep yet. */
  readonly pastRuns: Pick<PastRuns, "take">;
  /** The catalogue of the blocks, read again from the files. */
  readonly blocks: Pick<RepositoryBlocks, "refresh">;
  /** The tests of the repository, read again from their files. */
  readonly tests: Pick<RepositoryTests, "refresh">;
  /** The tests the designs wrote, read again from the test repository for the review. */
  readonly designs: Pick<DesignedTests, "refresh">;
}

/**
 * The operation that brings what the database of the instance keeps of the test repository back in step with its
 * files, for when they drifted apart: a person asks for it, and whatever shows it — a REST API, a terminal — calls it
 * and holds no rule of its own.
 *
 * @remarks
 * It reads the tests, those the designs wrote and the catalogue of the blocks again, keeps the runs the instance did not keep yet, and gives the executions
 * kept without their tests in steps what their report tells: how their steps ended, and their tests in steps, the
 * captures their report holds written to files. Each request otherwise reads the database alone.
 */
export class RepositorySync {
  readonly #options: RepositorySyncOptions;

  /** @param options - The test repository, where its executions are kept, its past runs, its tests, those its designs wrote and its catalogue of blocks. */
  constructor(options: RepositorySyncOptions) {
    this.#options = options;
  }

  /**
   * Reads the test repository again into the database of the instance.
   *
   * @returns How many runs were taken, how many executions gained what their report tells, how many blocks the catalogue holds, and how many tests the repository lists.
   * @throws When the database cannot be read, or refuses what it is given.
   */
  async sync(): Promise<RepositorySyncReport> {
    const { repository, executions, pastRuns, blocks, tests, designs } = this.#options;
    const listed = (await tests.refresh()).items.length;
    await designs.refresh();
    // The catalogue comes first: the tests in steps tell the steps of its blocks.
    const { items } = await blocks.refresh();
    const runs = await pastRuns.take();
    let read = 0;
    // A host without a repository has no report to read.
    if (repository !== undefined)
      for (const { id, report } of await executions.unread()) {
        const json = await readFile(join(repository, report), "utf8").catch(() => "");
        const reading = await readReport({ repository, report, json, blocks: items });
        if (reading.views.length === 0) continue;
        await executions.keepReading(id, reading);
        read += 1;
      }
    return { runs, executions: read, blocks: items.length, tests: listed };
  }
}
