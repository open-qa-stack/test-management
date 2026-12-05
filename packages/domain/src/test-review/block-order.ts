import type { ReviewStatus } from "./test-review.ts";

/** A block a design created for a test it wrote, written with it in the blocks folder of its application. */
export interface NewBlock {
  /** The application whose blocks folder holds it. */
  readonly application: string;
  /** The name it is exported under. */
  readonly name: string;
  /** The title of its step. */
  readonly title: string;
  /** The path of its file, relative to the root of the test repository. */
  readonly path: string;
  /** Why it was created: what no block of the repository did. */
  readonly reason: string;
}

/** A test to review, as the order of its blocks reads it: the blocks its design created for it, and those it uses. */
export interface BlockedProposal {
  readonly id: string;
  readonly title: string;
  /** The branch of its design: a block is created for one test of a design, and used by others of the same design. */
  readonly branch: string;
  /** The blocks its design created for it. */
  readonly newBlocks?: readonly NewBlock[];
  /** The blocks it uses that its design did not create for it, each as `<application>/<name>`. */
  readonly reusedBlocks?: readonly string[];
  /** Where it stands in the review. */
  readonly status: ReviewStatus;
}

/** A block a test uses that its design created for another test to review, with where that one stands. */
export interface BorrowedBlock {
  readonly application: string;
  readonly name: string;
  readonly path: string;
  /** The identifier of the test the block was created for. */
  readonly proposal: string;
  /** Its title. */
  readonly title: string;
  /** Where it stands in the review: the block enters the repository with it. */
  readonly status: ReviewStatus;
}

/**
 * The blocks a test uses that its design created for another of its tests, such as a journey that chains the blocks
 * created for the tests of each application: each is reviewed with the test it was created for.
 *
 * @param test - The test.
 * @param proposals - Every test of the designs, the test among them.
 * @returns The blocks, in the order the test uses them.
 */
export function borrowedBlocks(test: BlockedProposal, proposals: readonly BlockedProposal[]): BorrowedBlock[] {
  return (test.reusedBlocks ?? []).flatMap((reused) => {
    for (const other of proposals) {
      if (other.id === test.id || other.branch !== test.branch) continue;
      const block = other.newBlocks?.find(({ application, name }) => `${application}/${name}` === reused);
      if (block !== undefined)
        return [{ application: block.application, name: block.name, path: block.path, proposal: other.id, title: other.title, status: other.status }];
    }
    return [];
  });
}

/**
 * Why a test cannot be validated before the blocks it uses: a block created for another test enters the repository once
 * that test is validated, never with one that only uses it.
 *
 * @param path - The path of the test.
 * @param borrowed - The blocks it uses that were created for other tests to review.
 * @returns Why, naming each block and the test to validate first; none when every such test is validated.
 */
export function blockOrderRefusal(path: string, borrowed: readonly BorrowedBlock[]): string | undefined {
  const waiting = borrowed.filter(({ status }) => status !== "validated");
  if (waiting.length === 0) return undefined;
  const named = waiting.map(({ application, name, title }) => `${application}/${name}, proposed with "${title}"`).join("; ");
  return `The test ${path} uses blocks not validated yet: ${named}. Validate the test each was proposed with first, or set it aside.`;
}

/**
 * The tests that use a block created for a test set aside: each goes aside with it, since the block it needs never
 * enters the repository.
 *
 * @param aside - The test set aside.
 * @param proposals - Every test of the designs.
 * @returns The tests still to review that use one of its blocks, each with the first such block, as `<application>/<name>`.
 */
export function followersOf(aside: BlockedProposal, proposals: readonly BlockedProposal[]): { readonly id: string; readonly block: string }[] {
  const created = (aside.newBlocks ?? []).map(({ application, name }) => `${application}/${name}`);
  return proposals.flatMap((other) => {
    if (other.id === aside.id || other.branch !== aside.branch || other.status !== "in_review") return [];
    const block = other.reusedBlocks?.find((reused) => created.includes(reused));
    return block === undefined ? [] : [{ id: other.id, block }];
  });
}
