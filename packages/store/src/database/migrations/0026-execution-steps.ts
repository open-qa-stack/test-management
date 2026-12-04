import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of how each step of an execution ended, one row per title of a step, which tells the state of a
 * block without reading a report again. The executions kept before have none.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("execution_steps")
    .addColumn("execution_id", "text", (column) => column.notNull())
    .addColumn("title", "text", (column) => column.notNull())
    .addColumn("result", "text", (column) => column.notNull())
    .addPrimaryKeyConstraint("execution_steps_pk", ["execution_id", "title"])
    .execute();
  await database.schema.createIndex("execution_steps_title").on("execution_steps").column("title").execute();
}

/** The twenty-sixth migration: the steps of the executions. */
export const executionSteps: Migration = { up };
