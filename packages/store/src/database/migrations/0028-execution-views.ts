import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the tests of each execution in steps, as its report told them when the execution was kept: a
 * request reads them there rather than the report. The executions kept before have none until the test repository is
 * read again.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("execution_views")
    .addColumn("execution_id", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addColumn("file", "text", (column) => column.notNull())
    .addColumn("view", "json", (column) => column.notNull())
    .addPrimaryKeyConstraint("execution_views_pk", ["execution_id", "position"])
    .execute();
  await database.schema.createIndex("execution_views_file").on("execution_views").column("file").execute();
}

/** The twenty-eighth migration: the tests of the executions in steps. */
export const executionViews: Migration = { up };
