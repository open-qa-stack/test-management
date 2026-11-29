import {
  QualificationRefusedError,
  UnknownExecutionError,
  qualificationDraftOf,
  type Execution,
  type ExecutionList,
  type ExecutionQuery,
  type ExecutionStorePort,
  type TestExecution,
  type LastVerdict,
  type TestVersion,
} from "@open-qa-stack/domain";

/** How many executions of the tests of a file are read at most, the latest ones. */
export const FILE_EXECUTIONS_LIMIT = 100;

/**
 * The operations on the executions of tests the instance keeps. Whatever shows them — a REST API, a terminal — calls
 * these and holds no rule of its own.
 */
export class Executions {
  readonly #store: ExecutionStorePort;
  readonly #now: () => Date;

  /**
   * @param store - Where the executions are kept.
   * @param now - The clock of the qualifications; the system clock by default.
   */
  constructor(store: ExecutionStorePort, now: () => Date = () => new Date()) {
    this.#store = store;
    this.#now = now;
  }

  /**
   * @param query - Which executions, and how many.
   * @returns A page of the executions, the latest first, each with what came of each of its tests.
   * @throws `UnknownExecutionError` when the page starts after an execution the instance does not keep.
   */
  page(query: ExecutionQuery): Promise<ExecutionList> {
    return this.#store.page(query);
  }

  /**
   * @param id - The identifier of an execution.
   * @returns The execution, with what came of each of its tests.
   * @throws `UnknownExecutionError` when the instance keeps none under the identifier.
   */
  async get(id: string): Promise<Execution> {
    const execution = await this.#store.get(id);
    if (execution === undefined) throw new UnknownExecutionError(id);
    return execution;
  }

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @returns What came of its tests in the latest executions that ran them, at most {@link FILE_EXECUTIONS_LIMIT}, the latest first.
   */
  ofFile(path: string): Promise<TestExecution[]> {
    return this.#store.ofFile(path, FILE_EXECUTIONS_LIMIT);
  }

  /** @returns What came of each test the last time an execution ran it and did not skip it, by path then title. */
  verdicts(): Promise<LastVerdict[]> {
    return this.#store.verdicts();
  }

  /**
   * @param path - The path of a file of tests, relative to the root of the test repository.
   * @returns The versions of its tests, the latest first, then by their titles, each with how many executions ran it.
   */
  versions(path: string): Promise<TestVersion[]> {
    return this.#store.versions(path);
  }

  /**
   * Qualifies the failure of a test of an execution, as a person sees it: what the analyst read, confirmed, or another
   * qualification, with why when they say it. It takes the place of the reading, which stays, and of the qualifications
   * before, which are kept; it changes nothing of the verdict.
   *
   * @param id - The identifier of the execution.
   * @param asked - `{ path, title, qualification, comment? }`, as a client sends it.
   * @returns The execution, with the qualification.
   * @throws `UnknownExecutionError` when the instance keeps no execution under the identifier.
   * @throws `QualificationRefusedError` when what is asked is not valid, or the execution has no such failed test.
   */
  async qualify(id: string, asked: unknown): Promise<Execution> {
    const draft = qualificationDraftOf(asked);
    if (typeof draft === "string") throw new QualificationRefusedError(draft);
    const execution = await this.get(id);
    const failed = execution.results.filter(({ path, title, verdict }) => path === draft.path && title === draft.title && verdict === "failed");
    if (failed.length === 0)
      throw new QualificationRefusedError(`The execution ${id} has no failed test ${draft.path} › ${draft.title}: only a failure is qualified.`);
    const { qualification, comment } = draft;
    const at = this.#now().toISOString();
    for (const test of failed) await this.#store.qualify(id, test, { qualification, ...(comment === undefined ? {} : { comment }), at });
    return this.get(id);
  }
}
