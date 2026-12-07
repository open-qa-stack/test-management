import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** The steps a person asked to skip in a session that goes on, as a JSON array, which its host reads at each beat; empty while none is. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("sessions").addColumn("skipped_steps", "json").execute();
}

/** The thirty-sixth migration: the steps skipped in the sessions. */
export const sessionSkips: Migration = { up };
