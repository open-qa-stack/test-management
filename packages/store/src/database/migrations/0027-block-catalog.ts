import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the catalogue of the blocks of the test repository, as it was last read from its files: one row,
 * which a reading replaces.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("block_catalog")
    .addColumn("id", "integer", (column) => column.primaryKey().notNull())
    .addColumn("items", "json", (column) => column.notNull())
    .addColumn("anomalies", "json", (column) => column.notNull())
    .addColumn("read_at", "timestamptz(3)", (column) => column.notNull())
    .execute();
}

/** The twenty-seventh migration: the catalogue of the blocks. */
export const blockCatalog: Migration = { up };
