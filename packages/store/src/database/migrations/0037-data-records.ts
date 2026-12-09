import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the records the agents called an API on: one row for each application, collection and
 * identifier, with where it stands, the call that last changed it and the tests that rely on it.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("data_records")
    .addColumn("application", "text", (column) => column.notNull())
    .addColumn("collection", "text", (column) => column.notNull())
    .addColumn("identifier", "text", (column) => column.notNull())
    .addColumn("state", "text", (column) => column.notNull())
    .addColumn("changed_by", "text")
    .addColumn("users", "json", (column) => column.notNull())
    .addColumn("seen_at", "timestamptz(3)", (column) => column.notNull())
    .addPrimaryKeyConstraint("data_records_pk", ["application", "collection", "identifier"])
    .execute();
}

/** The thirty-seventh migration: the records of the applications the agents called. */
export const dataRecords: Migration = { up };
