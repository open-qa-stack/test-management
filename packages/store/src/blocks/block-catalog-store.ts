import type { BlockCatalog, BlockCatalogStorePort } from "@open-qa-stack/domain";
import type { Kysely } from "kysely";
import type { Database } from "../database/database.ts";
import type { StoreSchema } from "../database/schema.ts";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";

/** The one row of the catalogue. */
const ROW = 1;

/** The catalogue of the blocks of the test repository, as the database of the instance keeps it. */
export class BlockCatalogStore implements BlockCatalogStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** @returns The catalogue last kept; `undefined` before one is kept. */
  async current(): Promise<BlockCatalog | undefined> {
    const row = await this.#database.selectFrom("block_catalog").select(["items", "anomalies"]).where("id", "=", ROW).executeTakeFirst();
    return row === undefined ? undefined : { items: jsonOf(row.items), anomalies: jsonOf(row.anomalies) };
  }

  /** Keeps the catalogue in place of the one before. */
  async keep({ items, anomalies }: BlockCatalog, readAt: string): Promise<void> {
    const kept = { items: storedJson(items), anomalies: storedJson(anomalies), read_at: instant(readAt) };
    await this.#database
      .insertInto("block_catalog")
      .values({ id: ROW, ...kept })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(kept))
      .execute();
  }
}
