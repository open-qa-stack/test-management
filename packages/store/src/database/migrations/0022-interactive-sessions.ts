import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Gives each session whether its person asked to be questioned by the agents: none of those kept so far did, and keeps nothing. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("sessions").addColumn("interactive", "integer").execute();
}

/** The twenty-second migration: the sessions whose person answers the questions of the agents. */
export const interactiveSessions: Migration = { up };
