import type { TestDecision } from "./test-review.ts";

/** What keeps the decisions a person made of the tests the agents wrote. */
export interface TestDecisionStorePort {
  /** @returns Every decision, one by test. */
  list(): Promise<TestDecision[]>;

  /**
   * Keeps a decision in place of the one before for the same test, provided that one is still of the version before
   * the decision's: none for a decision of version 1.
   *
   * @returns Whether it was kept; not when another decision was kept since.
   */
  set(decision: TestDecision): Promise<boolean>;

  /**
   * Forgets the decision made of a test, which is then to review again, provided it is still of the version given.
   *
   * @returns Whether it was forgotten; not when another decision was kept since.
   */
  drop(id: string, version: number): Promise<boolean>;
}
