import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { executionSteps, type ExecutionStorePort, type RepositorySyncReport } from "@open-qa-stack/domain";
import type { RepositoryBlocks } from "../blocks/repository-blocks.ts";
import type { PastRuns } from "../executions/past-runs.ts";

/** What the resynchronisation of the test repository works with. */
export interface RepositorySyncOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, whose executions have no report to read. */
  readonly repository: string | undefined;
  /** Where the executions are kept, with their steps. */
  readonly executions: Pick<ExecutionStorePort, "stepless" | "keepSteps">;
  /** The runs of the repository the instance did not keep yet. */
  readonly pastRuns: Pick<PastRuns, "take">;
  /** The catalogue of the blocks, read again from the files. */
  readonly blocks: Pick<RepositoryBlocks, "refresh">;
}

/**
 * The operation that brings what the database of the instance keeps of the test repository back in step with its
 * files, for when they drifted apart: a person asks for it, and whatever shows it — a REST API, a terminal — calls it
 * and holds no rule of its own.
 *
 * @remarks
 * It keeps the runs the instance did not keep yet, gives the executions kept without their steps those their report
 * tells, and reads the catalogue of the blocks again. Each request otherwise reads the database alone.
 */
export class RepositorySync {
  readonly #options: RepositorySyncOptions;

  /** @param options - The test repository, where its executions are kept, its past runs and its catalogue of blocks. */
  constructor(options: RepositorySyncOptions) {
    this.#options = options;
  }

  /**
   * Reads the test repository again into the database of the instance.
   *
   * @returns How many runs were taken, how many executions gained their steps, and how many blocks the catalogue holds.
   * @throws When the database cannot be read, or refuses what it is given.
   */
  async sync(): Promise<RepositorySyncReport> {
    const { repository, executions, pastRuns, blocks } = this.#options;
    const runs = await pastRuns.take();
    let stepped = 0;
    // A host without a repository has no report to read the steps from.
    if (repository !== undefined)
      for (const { id, report } of await executions.stepless()) {
        const steps = executionSteps(await readFile(join(repository, report), "utf8").catch(() => ""));
        if (steps.length === 0) continue;
        await executions.keepSteps(id, steps);
        stepped += 1;
      }
    const catalog = await blocks.refresh();
    return { runs, executions: stepped, blocks: catalog.items.length };
  }
}
