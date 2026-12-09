import type { DataRecord } from "./data-record.ts";

/** The port of the store of the records the agents called an API on, which the runs share. */
export interface DataRecordStorePort {
  /** @returns Every record kept, by application, collection and identifier. */
  records(): Promise<readonly DataRecord[]>;

  /**
   * Keeps records in place of those kept under the same application, collection and identifier.
   *
   * @param records - The records.
   */
  keep(records: readonly DataRecord[]): Promise<void>;
}
