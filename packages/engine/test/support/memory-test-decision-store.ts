import type { TestDecision, TestDecisionStorePort } from "@open-qa-stack/domain";

/** What a person decided of the tests the agents wrote, kept in memory. */
export class MemoryTestDecisionStore implements TestDecisionStorePort {
  readonly #decisions = new Map<string, TestDecision>();

  list(): Promise<TestDecision[]> {
    return Promise.resolve([...this.#decisions.values()].toSorted((a, b) => a.id.localeCompare(b.id)));
  }

  set(decision: TestDecision): Promise<boolean> {
    const kept = (this.#decisions.get(decision.id)?.version ?? 0) === decision.version - 1;
    if (kept) this.#decisions.set(decision.id, decision);
    return Promise.resolve(kept);
  }

  drop(id: string, version: number): Promise<boolean> {
    const dropped = this.#decisions.get(id)?.version === version;
    if (dropped) this.#decisions.delete(id);
    return Promise.resolve(dropped);
  }
}
