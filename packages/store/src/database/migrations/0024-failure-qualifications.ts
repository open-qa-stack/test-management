import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Keeps with what came of a test in an execution how people qualified its failure, the oldest first, as a JSON text;
 * empty until someone did.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("execution_results").addColumn("qualifications", "text").execute();
}

/** The twenty-fourth migration: how people qualified each failure. */
export const failureQualifications: Migration = { up };
