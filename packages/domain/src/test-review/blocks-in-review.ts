import type { ReviewedTest } from "./test-review.ts";

/** A block a test still to review creates or changes: it enters the repository, or changes there, once the test is validated. */
export interface BlockInReview {
  readonly application: string;
  readonly name: string;
  /** The path of its file, relative to the root of the test repository. */
  readonly path: string;
  /** The title of its step, for a block the test creates; a block it changes keeps that of the catalogue. */
  readonly title?: string;
  /** Whether the test creates it, or changes it in the repository. */
  readonly change: "new" | "update";
  /** The test that proposes it. */
  readonly proposal: { readonly id: string; readonly title: string };
}

/**
 * The blocks the tests still to review create or change: those in review or in correction, in the order of the queue.
 *
 * @param tests - The tests of the queue of the review.
 * @returns The blocks, each with the test that proposes it.
 */
export function blocksInReview(tests: readonly Pick<ReviewedTest, "id" | "title" | "status" | "newBlocks" | "blocks">[]): BlockInReview[] {
  return tests
    .filter(({ status }) => status === "in_review" || status === "in_correction")
    .flatMap(({ id, title, newBlocks = [], blocks = [] }) => [
      ...newBlocks.map(({ application, name, path, title: step }): BlockInReview => ({
        application,
        name,
        path,
        title: step,
        change: "new",
        proposal: { id, title },
      })),
      ...blocks.flatMap(({ path, application, names }) =>
        names.map((name): BlockInReview => ({ application, name, path, change: "update", proposal: { id, title } })),
      ),
    ]);
}
