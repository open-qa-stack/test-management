import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Gives each session the browser of the instance it was asked from: none of those kept so far was, and keeps nothing. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("sessions").addColumn("browser", "text").execute();
}

/** The thirty-fourth migration: the sessions asked from a browser of the instance, whose agents read it again. */
export const sessionBrowsers: Migration = { up };
