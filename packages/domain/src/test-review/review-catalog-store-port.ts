import type { TestProposal } from "./test-review.ts";

/**
 * A test a design wrote, as the review keeps it once read from the state of its design, its plan and its branch: what
 * a person reads to decide of it, without where it stands nor what was decided of it, which change apart.
 */
export interface DesignedProposal extends Omit<TestProposal, "status" | "version" | "decision"> {
  /** The revision the design started from, which its branch is compared with. */
  readonly base: string;
  /** The files besides the tests its design changed, those it removed included: a test validated takes them into the working branch with its own. */
  readonly support: readonly string[];
}

/** The port of the store of the tests the designs wrote, as they were last read from the test repository. */
export interface ReviewCatalogStorePort {
  /** @returns The tests last kept, in the order of their designs; `undefined` before any reading is kept. */
  current(): Promise<readonly DesignedProposal[] | undefined>;

  /**
   * Keeps the tests in place of those before.
   *
   * @param proposals - The tests the designs wrote, in the order of their designs.
   * @param readAt - When they were read, as an ISO 8601 date.
   */
  keep(proposals: readonly DesignedProposal[], readAt: string): Promise<void>;
}
