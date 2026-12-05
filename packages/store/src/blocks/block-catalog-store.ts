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

  /** @returns The catalogue last kept, with when it was read; `undefined` before one is kept. */
  async current(): Promise<BlockCatalog | undefined> {
    const row = await this.#database.selectFrom("block_catalog").select(["items", "anomalies", "journeys", "read_at"]).where("id", "=", ROW).executeTakeFirst();
    if (row === undefined) return undefined;
    const journeys = row.journeys === null ? [] : jsonOf(row.journeys);
    return { items: jsonOf(row.items), anomalies: jsonOf(row.anomalies), journeys, readAt: instant(row.read_at) };
  }

  /** @returns Each title the blocks of each identifier were kept with, by identifier. */
  async titles(): Promise<ReadonlyMap<string, readonly string[]>> {
    const rows = await this.#database.selectFrom("block_titles").select(["block_id", "title"]).orderBy("block_id").orderBy("title").execute();
    const titles = new Map<string, string[]>();
    for (const { block_id, title } of rows) titles.set(block_id, [...(titles.get(block_id) ?? []), title]);
    return titles;
  }

  /** Keeps the catalogue in place of the one before, and the title of each block of an identifier. */
  async keep({ items, anomalies, journeys }: BlockCatalog, readAt: string): Promise<void> {
    const kept = { items: storedJson(items), anomalies: storedJson(anomalies), journeys: storedJson(journeys), read_at: instant(readAt) };
    const titles = items.flatMap(({ id, title }) => (id === undefined ? [] : [{ block_id: id, title }]));
    await this.#database.transaction().execute(async (transaction) => {
      await transaction
        .insertInto("block_catalog")
        .values({ id: ROW, ...kept })
        .onConflict((conflict) => conflict.column("id").doUpdateSet(kept))
        .execute();
      if (titles.length > 0)
        await transaction
          .insertInto("block_titles")
          .values(titles)
          .onConflict((conflict) => conflict.columns(["block_id", "title"]).doNothing())
          .execute();
    });
  }
}
