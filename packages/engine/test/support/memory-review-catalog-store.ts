import type { DesignedProposal, ReviewCatalogStorePort } from "@open-qa-stack/domain";

/** The tests the designs wrote kept in memory, by the rule of the port. */
export class MemoryReviewCatalogStore implements ReviewCatalogStorePort {
  #proposals: readonly DesignedProposal[] | undefined;
  /** When the tests kept were read. */
  readAt: string | undefined;

  current(): Promise<readonly DesignedProposal[] | undefined> {
    return Promise.resolve(this.#proposals);
  }

  keep(proposals: readonly DesignedProposal[], readAt: string): Promise<void> {
    this.#proposals = proposals;
    this.readAt = readAt;
    return Promise.resolve();
  }
}
