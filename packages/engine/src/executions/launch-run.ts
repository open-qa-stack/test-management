import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  CONFIG_FILE_NAME,
  InvalidConfigurationError,
  activityRefusal,
  LaunchRefusedError,
  launchProgress,
  validateConfig,
  type BlockCatalogStorePort,
  type CommandRunner,
  type EndedLaunch,
  type ExecutionOrigin,
  type ExecutionStorePort,
  type LaunchProgress,
  type LaunchRequest,
  type ResolvedConfig,
  type ReviewCatalogStorePort,
  type TestLaunch,
} from "@open-qa-stack/domain";
import { PinnedRun } from "@open-qa-stack/harness";
import type { Configuration } from "../configuration/configuration.ts";
import type { OpenRuntime } from "../ports/open-runtime.ts";
import { ExecutionRecorder } from "../sessions/execution-recorder.ts";
import { analyseFailures } from "./failure-analysis.ts";
import { LaunchCleanups, type CleanupBase } from "./launch-cleanups.ts";

/** How many times a launch runs again a test that failed: one that passes on a retry is flaky, not failed. */
export const LAUNCH_RETRIES = 1;

/** The folder of the launches, in the state folder of the test repository: each writes the progress of its run there. */
export const LAUNCHES_FOLDER = "launches";

/** What a launch of tests works with. */
export interface LaunchHost {
  /** Absolute path of the test repository the tests run in. */
  readonly repository: string;
  /** The operations on the configuration of the instance, which the launch reads the one in force from. */
  readonly configuration: Configuration;
  /** Where the execution is kept. */
  readonly store: ExecutionStorePort;
  /** The environment of the process: the secrets and the accounts the configuration names. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Runs the commands of the tests; in the test repository by default. */
  readonly runner?: CommandRunner;
  /** Opens the runtime of the agents, for the analyst that reads the tests that failed. */
  readonly openRuntime: (config: ResolvedConfig) => Promise<OpenRuntime>;
  readonly now: () => Date;
  /** Where the catalogue of the blocks is kept, read again once the execution is; none for a host that keeps none. */
  readonly catalogs?: BlockCatalogStorePort;
  /** Where the tests the designs wrote are kept, with the cleanups that run after them; `undefined` for a host that keeps none. */
  readonly reviews: ReviewCatalogStorePort | undefined;
  /** Reaches a database the cleanups run in; PostgreSQL itself when `undefined`. */
  readonly cleanupBase?: ((connectionString: () => string) => CleanupBase) | undefined;
}

/** Where the execution of a launch comes from: the schedule that launched it, else the campaign it is for, else a person. */
function originOf({ campaign, schedule }: TestLaunch): ExecutionOrigin {
  if (schedule !== undefined) return "schedule";
  return campaign === undefined ? "manual" : "campaign";
}

/**
 * One launch of tests of the repository, as they are, with no agent: the runner runs them at the version the
 * lockfile installs, against an environment the configuration declares, and their execution is kept with the
 * origin `manual`, `campaign` for the tests of a campaign, or `schedule` for those a schedule launched, as that of a session is. A test that fails is run once
 * more: one that passes then is flaky. Once the execution is kept, the analyst reads the tests that failed, : what it read is kept with the execution, before the launch ends.
 *
 * @remarks
 * The launch is made ready before it runs, so that what refuses it is told at once: a configuration that is
 * missing or not valid, an environment it does not declare, or none named when it declares several. Once
 * ready, it never fails: what the runner could not do — prepare the tests, reach the addresses, write its
 * report — and a store that refuses the execution end it with no execution, and say why.
 */
export class LaunchRun {
  /** The launch: the tests it runs, and where. */
  readonly launch: TestLaunch;
  readonly #host: LaunchHost;
  readonly #config: ResolvedConfig;
  /** Absolute path of the file the runner writes the progress of the run to. */
  readonly #progressFile: string;

  private constructor(host: LaunchHost, config: ResolvedConfig, launch: TestLaunch) {
    this.#host = host;
    this.#config = config;
    this.launch = launch;
    const folder = `launch-${launch.startedAt.replace(/[:.]/g, "-")}`;
    this.#progressFile = join(host.repository, config.repository.stateDir, LAUNCHES_FOLDER, folder, "progress.jsonl");
  }

  /** @returns How far the run went; `undefined` until the runner started. */
  async progress(): Promise<LaunchProgress | undefined> {
    const text = await readFile(this.#progressFile, "utf8").catch(() => undefined);
    return text === undefined ? undefined : launchProgress(text);
  }

  /**
   * Makes a launch ready: the configuration in force, the environment of the tests.
   *
   * @param host - What the launch works with.
   * @param request - The tests, and where.
   * @returns The launch, which has not run yet.
   * @throws `NoConfigurationError` or `InvalidConfigurationError` when the configuration in force is missing or not valid.
   * @throws `LaunchRefusedError` when the environment is not one the configuration declares, none is named among several, or an application forbids running tests there.
   */
  static async ready(host: LaunchHost, request: LaunchRequest): Promise<LaunchRun> {
    const revision = await host.configuration.current();
    const result = validateConfig(JSON.stringify(revision.document), host.env);
    if (!result.ok) throw new InvalidConfigurationError(CONFIG_FILE_NAME, result.errors, revision.number);
    const declared = [...new Set(result.config.applications.flatMap((application) => application.environments.map((environment) => environment.name)))];
    const environment = request.environment ?? (declared.length === 1 ? declared[0] : undefined);
    if (environment === undefined)
      throw new LaunchRefusedError(`Several environments are declared (${declared.join(", ")}): name the one the tests run against.`);
    if (!declared.includes(environment))
      throw new LaunchRefusedError(`The environment ${environment} is not declared: the configuration declares ${declared.join(", ")}.`);
    const refusal = activityRefusal(result.config.applications, environment, "run");
    if (refusal !== undefined) throw new LaunchRefusedError(refusal);
    const launch: TestLaunch = {
      startedAt: host.now().toISOString(),
      environment,
      paths: [...(request.paths ?? [])],
      ...(request.campaign === undefined ? {} : { campaign: request.campaign }),
      ...(request.schedule === undefined ? {} : { schedule: request.schedule }),
    };
    return new LaunchRun(host, result.config, launch);
  }

  /**
   * Runs the tests, then keeps their execution.
   *
   * @returns How the launch ended: the execution it kept, or why it kept none. It never rejects.
   */
  async run(): Promise<EndedLaunch> {
    const { repository, configuration, store, env, runner, now, catalogs } = this.#host;
    const { environment, paths, campaign, schedule } = this.launch;
    const ended = (end: Pick<EndedLaunch, "execution" | "failure">): EndedLaunch => ({ ...this.launch, endedAt: now().toISOString(), ...end });
    try {
      const pinned = new PinnedRun({
        config: this.#config,
        environment,
        repositoryRoot: repository,
        tests: paths,
        env,
        now,
        progressFile: this.#progressFile,
        retries: LAUNCH_RETRIES,
        ...(runner === undefined ? {} : { runner }),
      });
      // A launch of every test names none: what stops the preparation is told before the run, which would say it of no test.
      const prepared = await pinned.prepare();
      if (!prepared.ok) return ended({ failure: prepared.reason });
      // The rows of the databases the tests clean are counted before they run, so that a cleanup is kept only when it puts them back.
      const cleanups = await LaunchCleanups.prepare({ config: this.#config, env, reviews: this.#host.reviews, reach: this.#host.cleanupBase });
      const { result } = await pinned.run();
      if (result.report === undefined) return ended({ failure: result.tests[0]?.reason ?? "The runner wrote no report." });
      const execution = await new ExecutionRecorder({ repository, configuration, store, now, ...(catalogs === undefined ? {} : { catalogs }) }).record(
        result.report,
        {
          origin: originOf(this.launch),
          environment,
          ...(campaign === undefined ? {} : { campaignId: campaign }),
          ...(schedule === undefined ? {} : { scheduleId: schedule }),
        },
      );
      // The run read the report it wrote: the recorder reads it as well.
      const kept = (await store.get(execution!.id))!;
      const cleaned = await cleanups.after(kept.results.map((tested) => tested.path));
      // The execution is kept: an analysis that fails leaves its tests without a reading, and the launch as it ended.
      await analyseFailures({ repository, store, openRuntime: this.#host.openRuntime }, this.#config, kept).catch(() => undefined);
      return ended({ execution: execution!.id, ...cleaned });
    } catch (error) {
      return ended({ failure: error instanceof Error ? error.message : String(error) });
    }
  }
}
