import type { DataRecord, DataRecordState, DataRecordStorePort, DataRecordUser } from "@open-qa-stack/domain";
import type { Kysely } from "kysely";
import type { Database } from "../database/database.ts";
import type { StoreSchema } from "../database/schema.ts";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";

/** The records the agents called an API on, as the database of the instance keeps them. */
export class DataRecordStore implements DataRecordStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** @returns Every record kept, by application, collection and identifier. */
  async records(): Promise<readonly DataRecord[]> {
    const rows = await this.#database.selectFrom("data_records").selectAll().orderBy("application").orderBy("collection").orderBy("identifier").execute();
    return rows.map((row) => ({
      application: row.application,
      collection: row.collection,
      identifier: row.identifier,
      state: row.state as DataRecordState,
      ...(row.changed_by === null ? {} : { changedBy: row.changed_by }),
      users: jsonOf<readonly DataRecordUser[]>(row.users),
      seenAt: instant(row.seen_at),
    }));
  }

  /** Keeps records in place of those kept under the same application, collection and identifier. */
  async keep(records: readonly DataRecord[]): Promise<void> {
    if (records.length === 0) return;
    const rows = records.map(({ application, collection, identifier, state, changedBy, users, seenAt }) => ({
      application,
      collection,
      identifier,
      state,
      changed_by: changedBy ?? null,
      users: storedJson(users),
      seen_at: instant(seenAt),
    }));
    await this.#database.transaction().execute(async (transaction) => {
      for (const row of rows)
        await transaction
          .insertInto("data_records")
          .values(row)
          .onConflict((conflict) =>
            conflict.columns(["application", "collection", "identifier"]).doUpdateSet({
              state: row.state,
              changed_by: row.changed_by,
              users: row.users,
              seen_at: row.seen_at,
            }),
          )
          .execute();
    });
  }
}
