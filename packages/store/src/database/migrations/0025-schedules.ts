import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates the table of the schedules, each with its latest occurrence, and keeps with an execution the schedule that
 * launched it. The executions kept before come from none.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("schedules")
    .addColumn("id", "text", (column) => column.primaryKey().notNull())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("time", "text", (column) => column.notNull())
    .addColumn("day", "text")
    .addColumn("campaign_id", "text")
    .addColumn("environment", "text")
    .addColumn("paths", "json", (column) => column.notNull())
    .addColumn("active", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz(3)", (column) => column.notNull())
    .addColumn("last_at", "timestamptz(3)")
    .addColumn("last_refusal", "text")
    .execute();
  await database.schema.alterTable("executions").addColumn("schedule_id", "text").execute();
}

/** The twenty-fifth migration: the schedules, and the schedule of an execution. */
export const schedules: Migration = { up };
