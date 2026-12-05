import { readFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative } from "node:path";
import {
  DEFAULT_REPOSITORY,
  reportedFile,
  UnknownCaptureError,
  UnknownExecutionError,
  UnknownTraceError,
  type ConfigurationQueries,
  type ExecutionStorePort,
  type KeptView,
  type TestReading,
} from "@open-qa-stack/domain";

/** A capture of a step, as a person's browser shows it. */
export interface StepCapture {
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/**
 * The operations that read a test of the repository in steps, from the latest execution that ran it or from one the
 * instance keeps: its steps, where it failed, what its failed assertion expected and received, the capture of each
 * step, and the trace the runner kept of it. Whatever shows them — a REST API, a terminal — calls these and holds no rule of its own.
 *
 * @remarks
 * The tests in steps are those the database of the instance keeps with each execution, read once from its report
 * when the execution was kept: no report is read again. The captures and the traces stay files of the test
 * repository, read when they are asked for.
 */
export class TestReadings {
  readonly #repository: string | undefined;
  readonly #configuration: ConfigurationQueries;
  readonly #executions: ExecutionStorePort;

  /**
   * @param repository - Absolute path of the test repository; `undefined` for a host that has none, which reads none.
   * @param configuration - What tells the revision in force of the configuration, which names its folders.
   * @param executions - Where the executions are kept, with their tests in steps.
   */
  constructor(repository: string | undefined, configuration: ConfigurationQueries, executions: ExecutionStorePort) {
    this.#repository = repository;
    this.#configuration = configuration;
    this.#executions = executions;
  }

  /**
   * @param path - The path of a test, relative to the root of the test repository.
   * @param execution - The identifier of an execution to read the test from; the latest that ran it when left out.
   * @returns The test in steps; without a view when no execution kept ran it, or the execution named did not.
   * @throws `UnknownExecutionError` when the instance keeps no execution under the identifier.
   */
  async read(path: string, execution?: string): Promise<TestReading> {
    const found = await this.#find(path, execution);
    if (found === undefined) return { path };
    const trace = found.view.details.trace;
    return {
      path,
      execution: found.execution.id,
      run: basename(dirname(found.execution.report)),
      ranAt: found.execution.ranAt,
      view: found.view,
      traced: trace !== undefined && this.#within(trace),
    };
  }

  /**
   * @param path - The path of a test, relative to the root of the test repository.
   * @param execution - The identifier of an execution to read the trace from; the latest that ran the test when left out.
   * @returns The trace the run kept of the test, the archive its latest attempt wrote, which the trace viewer of Playwright opens.
   * @throws `UnknownExecutionError` when the instance keeps no execution under the identifier; `UnknownTraceError`
   * when no execution ran the test, or it kept no trace of it that can be read in the test repository.
   */
  async trace(path: string, execution?: string): Promise<Uint8Array> {
    const trace = (await this.#find(path, execution))?.view.details.trace;
    // A trace is read only when the file the runner wrote is in the test repository.
    if (trace === undefined || !this.#within(trace)) throw new UnknownTraceError(path);
    try {
      return await readFile(trace);
    } catch {
      throw new UnknownTraceError(path);
    }
  }

  /**
   * @param path - The path of a test, relative to the root of the test repository.
   * @param step - The number of one of its steps, from 1.
   * @param execution - The identifier of an execution to read the capture from; the latest that ran the test when left out.
   * @returns The capture of the step, as its execution kept it.
   * @throws `UnknownExecutionError` when the instance keeps no execution under the identifier; `UnknownCaptureError`
   * when no execution ran the test, or kept no capture of the step that can be read.
   */
  async capture(path: string, step: number, execution?: string): Promise<StepCapture> {
    const capture = (await this.#find(path, execution))?.view.steps.find((candidate) => candidate.number === step)?.capture;
    // A capture is read only when its file is in the test repository.
    if (capture?.path === undefined || !this.#within(capture.path)) throw new UnknownCaptureError(path, step);
    try {
      return { contentType: capture.contentType, bytes: await readFile(capture.path) };
    } catch {
      throw new UnknownCaptureError(path, step);
    }
  }

  /** The test of a path in steps, as the execution named or the latest that ran it kept it. */
  async #find(path: string, execution: string | undefined): Promise<KeptView | undefined> {
    if (execution !== undefined && (await this.#executions.get(execution)) === undefined) throw new UnknownExecutionError(execution);
    const revision = await this.#configuration.inForce();
    if (this.#repository === undefined || revision === undefined) return undefined;
    const { appsDir } = { ...DEFAULT_REPOSITORY, ...revision.document.repository };
    return this.#executions.view(reportedFile(appsDir, path), execution);
  }

  /** Whether a file the runner wrote is inside the test repository. */
  #within(file: string): boolean {
    const inside = relative(this.#repository!, file);
    return isAbsolute(file) && inside !== "" && !inside.startsWith("..") && !isAbsolute(inside);
  }
}
