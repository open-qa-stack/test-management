import type { RepositoryTestList, TestCatalog, TestCatalogStorePort, TestSource } from "@open-qa-stack/domain";
import type { Kysely } from "kysely";
import type { Database } from "../database/database.ts";
import type { StoreSchema } from "../database/schema.ts";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";

/** The one row of the catalogue. */
const ROW = 1;

/** The catalogue of the tests of the test repository, with the text of their files, as the database of the instance keeps it. */
export class TestCatalogStore implements TestCatalogStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** @returns The tests last kept; `undefined` before any is kept. */
  async current(): Promise<RepositoryTestList | undefined> {
    const row = await this.#database.selectFrom("test_catalog").select(["items", "anomalies"]).where("id", "=", ROW).executeTakeFirst();
    return row === undefined ? undefined : { items: jsonOf(row.items), anomalies: jsonOf(row.anomalies) };
  }

  /** @returns The file of the path with its text as last read; `undefined` for one the catalogue does not hold. */
  async source(path: string): Promise<TestSource | undefined> {
    return this.#database.selectFrom("test_sources").select(["path", "content"]).where("path", "=", path).executeTakeFirst();
  }

  /** Keeps the catalogue in place of the one before, the files of the one before removed. */
  async keep({ items, anomalies, sources }: TestCatalog, readAt: string): Promise<void> {
    const kept = { items: storedJson(items), anomalies: storedJson(anomalies), read_at: instant(readAt) };
    await this.#database.transaction().execute(async (transaction) => {
      await transaction
        .insertInto("test_catalog")
        .values({ id: ROW, ...kept })
        .onConflict((conflict) => conflict.column("id").doUpdateSet(kept))
        .execute();
      await transaction.deleteFrom("test_sources").execute();
      if (sources.length > 0)
        await transaction
          .insertInto("test_sources")
          .values(sources.map(({ path, content }) => ({ path, content })))
          .execute();
    });
  }
}
