import type { Execution, ExecutionList, ExecutionQuery, ExecutionResult, TestExecution, LastVerdict } from "./execution.ts";
import type { ExecutionReading, HumanQualification } from "./failure-reading.ts";
import type { BlockState } from "../blocks/block.ts";
import type { ExecutionStep } from "./execution-steps.ts";
import type { ExecutionView } from "./execution-views.ts";
import type { QaView } from "../report/qa-view.ts";
import type { TestVersion } from "./test-version.ts";

/** What the report of an execution tells, read once when the execution is kept: how its steps ended, and its tests in steps. */
export interface ReportReading {
  /** How each step ended, one per title. */
  readonly steps: readonly ExecutionStep[];
  /** Each test in steps, in the order of the report, its captures in files. */
  readonly views: readonly ExecutionView[];
}

/** A test in steps as an execution kept it. */
export interface KeptView {
  /** The execution, by its identifier, when it ran, and its report relative to the test repository. */
  readonly execution: Pick<Execution, "id" | "ranAt" | "report">;
  readonly view: QaView;
}

/** The port of the store of the executions of tests: what the operations on executions ask of what keeps them, whatever keeps them. */
export interface ExecutionStorePort {
  /**
   * Keeps an execution, with what came of each of its tests, all of it or nothing: each result with a digest of its
   * test is kept under the version of the test it ran at, by the rule of `versionStep`, whatever version it gives.
   *
   * @param execution - The execution, under an identifier no other one has.
   * @param reading - What its report tells: how each step ended, and its tests in steps; none by default.
   */
  add(execution: Execution, reading?: ReportReading): Promise<void>;

  /**
   * @param titles - Titles of steps.
   * @returns For each title an execution kept a step of, how that step ended in the latest such execution, with it.
   */
  latestSteps(titles: readonly string[]): Promise<ReadonlyMap<string, BlockState>>;

  /**
   * @param file - The file of a test, relative to the folder of the applications, as the reports name it.
   * @param execution - The identifier of an execution to read the test from; the latest that ran it when left out.
   * @returns The first test of the file, in steps, as that execution kept it; none when it kept no such test.
   */
  view(file: string, execution?: string): Promise<KeptView | undefined>;

  /** @returns Each execution it keeps no test in steps of, the earliest first, by its identifier, with its report relative to the test repository. */
  unread(): Promise<Pick<Execution, "id" | "report">[]>;

  /**
   * Keeps what the report of an execution tells, for one kept without it: what it keeps already stays as it is, and an
   * execution it does not keep is passed over.
   *
   * @param id - The identifier of the execution.
   * @param reading - How each step of its report ended, and its tests in steps.
   */
  keepReading(id: string, reading: ReportReading): Promise<void>;

  /**
   * @param query - Which executions, and how many.
   * @returns A page of the executions, the latest first, each with its results.
   * @throws `UnknownExecutionError` when the query starts after an execution it does not keep.
   */
  page(query: ExecutionQuery): Promise<ExecutionList>;

  /** @returns The execution of an identifier with its results, each with what came of its test before; `undefined` when it keeps none under it. */
  get(id: string): Promise<Execution | undefined>;

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @param limit - How many results at most.
   * @returns What came of the tests of the file in each execution that ran them, the latest first.
   */
  ofFile(path: string, limit: number): Promise<TestExecution[]>;

  /** @returns What came of each test the last time an execution ran it and did not skip it, by path then title. */
  verdicts(): Promise<LastVerdict[]>;

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @returns The versions of its tests, the latest first, then by their titles.
   */
  versions(path: string): Promise<TestVersion[]>;

  /** @returns The executions of a campaign, each with its results, in any order. */
  ofCampaign(campaignId: string): Promise<Execution[]>;

  /**
   * Keeps what the analyst read of the tests of an execution, each in place of what was kept of it before; a test the
   * execution did not run is passed over.
   *
   * @param id - The identifier of the execution.
   * @param readings - What was read of each test.
   */
  read(id: string, readings: readonly ExecutionReading[]): Promise<void>;

  /**
   * Keeps how a person qualified the failure of a test of an execution, after those kept of it before.
   *
   * @param id - The identifier of the execution.
   * @param test - The test, by its path, its titles and its project.
   * @param qualification - How they qualified it.
   */
  qualify(id: string, test: Pick<ExecutionResult, "path" | "title" | "project">, qualification: HumanQualification): Promise<void>;

  /** @returns The report of each execution it keeps, relative to the test repository. */
  reports(): Promise<string[]>;
}
