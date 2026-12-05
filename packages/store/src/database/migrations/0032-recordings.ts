import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Creates the table of the recordings of the navigations a person made from the console, each with its steps. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("recordings")
    .addColumn("id", "text", (column) => column.primaryKey().notNull())
    .addColumn("application", "text", (column) => column.notNull())
    .addColumn("environment", "text", (column) => column.notNull())
    .addColumn("started_at", "timestamptz(3)", (column) => column.notNull())
    .addColumn("stopped_at", "timestamptz(3)", (column) => column.notNull())
    .addColumn("steps", "json", (column) => column.notNull())
    .addColumn("step_count", "integer", (column) => column.notNull())
    .execute();
}

/** The thirty-second migration: the recordings of navigations. */
export const recordings: Migration = { up };
