import type { DesignedProposal, ReviewCatalogStorePort } from "@open-qa-stack/domain";
import type { Kysely } from "kysely";
import type { Database } from "../database/database.ts";
import type { StoreSchema } from "../database/schema.ts";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";

/** The one row of the catalogue. */
const ROW = 1;

/** The tests the designs wrote, as the database of the instance keeps them for the review. */
export class ReviewCatalogStore implements ReviewCatalogStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** @returns The tests last kept; `undefined` before any reading is kept. */
  async current(): Promise<readonly DesignedProposal[] | undefined> {
    const row = await this.#database.selectFrom("review_catalog").select("items").where("id", "=", ROW).executeTakeFirst();
    return row === undefined ? undefined : jsonOf(row.items);
  }

  /** Keeps the tests in place of those before. */
  async keep(proposals: readonly DesignedProposal[], readAt: string): Promise<void> {
    const kept = { items: storedJson(proposals), read_at: instant(readAt) };
    await this.#database
      .insertInto("review_catalog")
      .values({ id: ROW, ...kept })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(kept))
      .execute();
  }
}
