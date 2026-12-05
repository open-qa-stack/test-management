import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Dates when a person held the agents of a session between two actions, which its host reads at each beat; empty while they go on. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("sessions").addColumn("paused_at", "timestamptz(3)").execute();
}

/** The thirty-third migration: the pauses of the sessions. */
export const sessionPauses: Migration = { up };
