import type { Execution, ExecutionList, ExecutionQuery, ExecutionResult, TestExecution, LastVerdict } from "./execution.ts";
import type { ExecutionReading, HumanQualification } from "./failure-reading.ts";
import type { BlockState } from "../blocks/block.ts";
import type { ExecutionStep } from "./execution-steps.ts";
import type { TestVersion } from "./test-version.ts";

/** The port of the store of the executions of tests: what the operations on executions ask of what keeps them, whatever keeps them. */
export interface ExecutionStorePort {
  /**
   * Keeps an execution, with what came of each of its tests, all of it or nothing: each result with a digest of its
   * test is kept under the version of the test it ran at, by the rule of `versionStep`, whatever version it gives.
   *
   * @param execution - The execution, under an identifier no other one has.
   * @param steps - How each step of its report ended, one per title; none by default.
   */
  add(execution: Execution, steps?: readonly ExecutionStep[]): Promise<void>;

  /**
   * @param titles - Titles of steps.
   * @returns For each title an execution kept a step of, how that step ended in the latest such execution, with it.
   */
  latestSteps(titles: readonly string[]): Promise<ReadonlyMap<string, BlockState>>;

  /** @returns Each execution it keeps no step of, by its identifier, with its report relative to the test repository. */
  stepless(): Promise<Pick<Execution, "id" | "report">[]>;

  /**
   * Keeps how the steps of an execution ended, for one kept without them; an execution it does not keep is passed over.
   *
   * @param id - The identifier of the execution.
   * @param steps - How each step of its report ended, one per title.
   */
  keepSteps(id: string, steps: readonly ExecutionStep[]): Promise<void>;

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
