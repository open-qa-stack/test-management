import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { FailureAnalyst, runAgentTask, taskEnd, taskLimits, type FailedTest } from "@open-qa-stack/agents";
import { failureScreenshots, readsImages, type AgentEvent, type Execution, type ExecutionStorePort, type ResolvedConfig } from "@open-qa-stack/domain";
import type { OpenRuntime } from "../ports/open-runtime.ts";
import { SpokenRuntime } from "../runtime/spoken-runtime.ts";
import { TeamRuntime } from "../runtime/team-runtime.ts";

/** How many runs before this one the history of a failed test tells. */
export const HISTORY_LENGTH = 10;

/** What the analysis of an execution works with. */
export interface AnalysisHost {
  /** Absolute path of the test repository, where the files of the tests are read. */
  readonly repository: string;
  /** Where the execution is kept, and its readings with it. */
  readonly store: ExecutionStorePort;
  /** Opens the runtime of the agents on the model of the configuration. */
  readonly openRuntime: (config: ResolvedConfig) => Promise<OpenRuntime>;
}

/**
 * Reads the tests that failed in an execution, and keeps what the analyst read of each with it: a qualification, a
 * confidence, its sources and why, or why it read nothing. Each failed test is given with what came of it in the
 * `HISTORY_LENGTH` runs before, and the text of its file. The analyst speaks the language of the configuration and
 * follows what the team asks of it, under the limits of a task. A model that reads images is shown the screenshot the
 * runner took of a test as it failed, while the file is there. A runtime that cannot be opened leaves each failed test
 * with why. An execution without a failed test is not read.
 *
 * @param host - What the analysis works with.
 * @param config - The resolved configuration the tests ran with.
 * @param execution - The execution, as the store keeps it.
 */
export async function analyseFailures(host: AnalysisHost, config: ResolvedConfig, execution: Execution): Promise<void> {
  const failed = execution.results.filter((result) => result.verdict === "failed");
  if (failed.length === 0) return;
  const report = await readFile(join(host.repository, execution.report), "utf8").catch(() => "");
  // The next run clears the screenshots of this one: a file gone is no screenshot.
  const kept = await Promise.all(
    failureScreenshots(report, config.repository.appsDir).map(async (shot) =>
      (await access(shot.screenshot).then(
        () => true,
        () => false,
      ))
        ? [shot]
        : [],
    ),
  );
  const screenshotOf = (path: string, title: string, project: string) =>
    kept.flat().find((shot) => shot.path === path && shot.title === title && shot.project === project)?.screenshot;
  const tests: FailedTest[] = await Promise.all(
    failed.map(async ({ path, title, project, failure }) => {
      const before = (await host.store.ofFile(path, HISTORY_LENGTH * 5)).filter(
        (run) => run.id !== execution.id && run.result.title === title && run.result.project === project && run.result.verdict !== "skipped",
      );
      const text = await readFile(join(host.repository, path), "utf8").catch(() => undefined);
      const screenshot = screenshotOf(path, title, project);
      return {
        path,
        title,
        project,
        ...(failure === undefined ? {} : { failure }),
        history: before.slice(0, HISTORY_LENGTH).map((run) => run.result.verdict),
        ...(text === undefined ? {} : { text }),
        ...(screenshot === undefined ? {} : { screenshot }),
      };
    }),
  );
  let open: OpenRuntime;
  try {
    open = await host.openRuntime(config);
  } catch (error) {
    const unavailable = `The model could not be reached: ${error instanceof Error ? error.message : String(error)}`;
    await host.store.read(
      execution.id,
      tests.map(({ path, title, project }) => ({ path, title, project, reading: { unavailable } })),
    );
    return;
  }
  try {
    const runtime = new TeamRuntime(new SpokenRuntime(open.runtime, config.language), config.agents, () => undefined);
    const analyst = new FailureAnalyst(
      async (task) => {
        const events: AgentEvent[] = [];
        await runAgentTask(runtime, { ...task, events }, taskLimits(config));
        return taskEnd(events).last;
      },
      readsImages(config.model) ? (path) => readFile(path) : undefined,
    );
    await host.store.read(execution.id, await analyst.read(execution.environment, tests));
  } finally {
    await open.close();
  }
}
