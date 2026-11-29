import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Gives each decision of a test to review and each defect its version, which a decision sends back so that one made
 * from a state another replaced since is refused: those kept so far are at version 1.
 */
async function up(database: Kysely<unknown>): Promise<void> {
  for (const table of ["test_decisions", "defects"])
    await database.schema
      .alterTable(table)
      .addColumn("version", "integer", (column) => column.notNull().defaultTo(1))
      .execute();
}

/** The twenty-first migration: the versions of the decisions and of the defects. */
export const decisionVersions: Migration = { up };
