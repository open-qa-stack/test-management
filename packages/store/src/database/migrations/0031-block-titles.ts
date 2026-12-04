import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the titles each identifier of a block was read with, which its former results are kept under:
 * one row for each identifier and each of its titles.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("block_titles")
    .addColumn("block_id", "text", (column) => column.notNull())
    .addColumn("title", "text", (column) => column.notNull())
    .addPrimaryKeyConstraint("block_titles_pk", ["block_id", "title"])
    .execute();
}

/** The thirty-first migration: the titles of the blocks by their identifiers. */
export const blockTitles: Migration = { up };
