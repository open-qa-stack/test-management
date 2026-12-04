import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the tests the designs wrote, as they were last read from the test repository: one row, which a
 * reading replaces.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("review_catalog")
    .addColumn("id", "integer", (column) => column.primaryKey().notNull())
    .addColumn("items", "json", (column) => column.notNull())
    .addColumn("read_at", "timestamptz(3)", (column) => column.notNull())
    .execute();
}

/** The thirtieth migration: the tests the designs wrote, for the review. */
export const reviewCatalog: Migration = { up };
