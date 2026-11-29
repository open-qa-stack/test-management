import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Keeps with what came of a test in an execution what the analyst read of its failure, or why it read nothing, as a
 * JSON text; empty until the analysis ended, and for the tests that did not fail.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("execution_results").addColumn("reading", "text").execute();
}

/** The twenty-third migration: what the analyst read of each failure. */
export const failureReadings: Migration = { up };
