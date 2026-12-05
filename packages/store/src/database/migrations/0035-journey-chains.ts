import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Gives the catalogue of the blocks the journeys that chain them: none for the catalogue kept so far, read again soon after. */
async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema.alterTable("block_catalog").addColumn("journeys", "json").execute();
}

/** The thirty-fifth migration: the journeys of the catalogue of the blocks, as their code chains them. */
export const journeyChains: Migration = { up };
