import type { DataRecord, DataRecordStorePort } from "@open-qa-stack/domain";

/** The records the agents called an API on, kept in memory, with how many times the runs read and kept them. */
export class MemoryDataRecordStore implements DataRecordStorePort {
  readonly #records = new Map<string, DataRecord>();
  /** How many times a run read the records. */
  read = 0;
  /** How many times a run kept records. */
  kept = 0;

  records(): Promise<readonly DataRecord[]> {
    this.read += 1;
    return Promise.resolve([...this.#records.values()]);
  }

  keep(records: readonly DataRecord[]): Promise<void> {
    this.kept += 1;
    for (const record of records) this.#records.set(JSON.stringify([record.application, record.collection, record.identifier]), record);
    return Promise.resolve();
  }
}
