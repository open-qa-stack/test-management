import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the tables of the catalogue of the tests of the test repository, as it was last read from its files: one row
 * of the tests, and the text of each file they were read from, which a reading replaces together.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("test_catalog")
    .addColumn("id", "integer", (column) => column.primaryKey().notNull())
    .addColumn("items", "json", (column) => column.notNull())
    .addColumn("anomalies", "json", (column) => column.notNull())
    .addColumn("read_at", "timestamptz(3)", (column) => column.notNull())
    .execute();
  await database.schema
    .createTable("test_sources")
    .addColumn("path", "text", (column) => column.primaryKey().notNull())
    .addColumn("content", "text", (column) => column.notNull())
    .execute();
}

/** The twenty-ninth migration: the catalogue of the tests. */
export const testCatalog: Migration = { up };
