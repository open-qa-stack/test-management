import type { RecordedStep, Recording, RecordingStorePort, RecordingSummary } from "@open-qa-stack/domain";
import type { Kysely, Selectable } from "kysely";
import type { Database } from "../database/database.ts";
import type { RecordingsTable, StoreSchema } from "../database/schema.ts";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";

/** The recordings of navigations, as the database of the instance keeps them. */
export class RecordingStore implements RecordingStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** Keeps a recording once it stopped. */
  async add({ id, application, environment, startedAt, stoppedAt, steps }: Recording): Promise<void> {
    await this.#database
      .insertInto("recordings")
      .values({
        id,
        application,
        environment,
        started_at: instant(startedAt),
        stopped_at: instant(stoppedAt),
        steps: storedJson(steps),
        step_count: steps.length,
      })
      .execute();
  }

  /** @returns The recordings kept, the latest started first, without their steps. */
  async list(): Promise<RecordingSummary[]> {
    const rows = await this.#database
      .selectFrom("recordings")
      .select(["id", "application", "environment", "started_at", "stopped_at", "step_count"])
      .orderBy("started_at", "desc")
      .orderBy("id")
      .execute();
    return rows.map((row) => ({ ...summaryOf(row), stepCount: row.step_count }));
  }

  /** @returns The recording of the identifier; `undefined` when none is kept under it. */
  async get(id: string): Promise<Recording | undefined> {
    const row = await this.#database.selectFrom("recordings").selectAll().where("id", "=", id).executeTakeFirst();
    return row === undefined ? undefined : { ...summaryOf(row), steps: jsonOf(row.steps) };
  }

  /** Replaces the steps of a recording kept; does nothing when none is kept under the identifier. */
  async replaceSteps(id: string, steps: readonly RecordedStep[]): Promise<void> {
    await this.#database
      .updateTable("recordings")
      .set({ steps: storedJson(steps), step_count: steps.length })
      .where("id", "=", id)
      .execute();
  }
}

/** What a row tells of a recording, but its steps. */
function summaryOf(row: Pick<Selectable<RecordingsTable>, "id" | "application" | "environment" | "started_at" | "stopped_at">): Omit<Recording, "steps"> {
  return { id: row.id, application: row.application, environment: row.environment, startedAt: instant(row.started_at), stoppedAt: instant(row.stopped_at) };
}
