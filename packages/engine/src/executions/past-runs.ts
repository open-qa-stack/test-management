import { readdir, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { DEFAULT_REPOSITORY, executionResults, runFolderDate, RUNS_FOLDER, type ConfigurationQueries, type ExecutionStorePort } from "@open-qa-stack/domain";
import type { RepositoryBlocks } from "../blocks/repository-blocks.ts";
import { readReport } from "./report-reading.ts";

/** The name of the report a run writes in its folder, the JSON of the Playwright reporter. */
const REPORT_FILE = "report.json";

/**
 * Takes into the store of the executions the runs of the test repository that ran before the instance kept them:
 * the folders `<stateDir>/runs/run-<date>/` whose report the store does not hold yet.
 *
 * @remarks
 * Such an execution comes from a session of design, which is not known any more; it is dated by the start of its
 * run, and keeps no version: the commit and the files of then are gone.
 */
export class PastRuns {
  readonly #repository: string | undefined;
  readonly #configuration: ConfigurationQueries;
  readonly #store: ExecutionStorePort;
  readonly #blocks: Pick<RepositoryBlocks, "catalog"> | undefined;

  /**
   * @param repository - Absolute path of the test repository; `undefined` for a host that has none, which takes none.
   * @param configuration - What tells the revision in force of the configuration, which names its folders.
   * @param store - Where the executions are kept.
   * @param blocks - The catalogue of the blocks, whose steps the tests in steps tell; none for tests whose blocks are not told.
   */
  constructor(repository: string | undefined, configuration: ConfigurationQueries, store: ExecutionStorePort, blocks?: Pick<RepositoryBlocks, "catalog">) {
    this.#repository = repository;
    this.#configuration = configuration;
    this.#store = store;
    this.#blocks = blocks;
  }

  /**
   * Keeps each run whose report the store does not hold, the earliest first.
   *
   * @returns How many runs were taken.
   * @throws When the store cannot be read, or refuses an execution.
   */
  async take(): Promise<number> {
    const revision = await this.#configuration.inForce();
    if (this.#repository === undefined || revision === undefined) return 0;
    const { appsDir, stateDir } = { ...DEFAULT_REPOSITORY, ...revision.document.repository };
    const kept = new Set(await this.#store.reports());
    const folders = await readdir(join(this.#repository, stateDir, RUNS_FOLDER), { withFileTypes: true }).catch(() => []);
    let taken = 0;
    for (const name of folders
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((left, right) => left.localeCompare(right))) {
      const ranAt = runFolderDate(name);
      const report = posix.join(stateDir, RUNS_FOLDER, name, REPORT_FILE);
      if (ranAt === undefined || kept.has(report)) continue;
      const json = await readFile(join(this.#repository, report), "utf8").catch(() => "");
      const results = executionResults(json, appsDir);
      if (results === undefined) continue;
      const blocks = this.#blocks === undefined ? [] : (await this.#blocks.catalog()).items;
      await this.#store.add({ id: name, origin: "design", ranAt, report, results }, await readReport({ repository: this.#repository, report, json, blocks }));
      taken += 1;
    }
    return taken;
  }
}
