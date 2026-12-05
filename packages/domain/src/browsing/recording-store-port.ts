import type { RecordedStep, Recording, RecordingSummary } from "./shared-browser.ts";

/** The port of the store of the recordings of navigations. */
export interface RecordingStorePort {
  /** Keeps a recording once it stopped. */
  add(recording: Recording): Promise<void>;

  /** @returns The recordings kept, the latest started first, without their steps. */
  list(): Promise<RecordingSummary[]>;

  /** @returns The recording of the identifier; `undefined` when none is kept under it. */
  get(id: string): Promise<Recording | undefined>;

  /** Replaces the steps of a recording kept; does nothing when none is kept under the identifier. */
  replaceSteps(id: string, steps: readonly RecordedStep[]): Promise<void>;
}
