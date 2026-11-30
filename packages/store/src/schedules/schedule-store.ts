import type { Schedule, ScheduleOccurrence, ScheduleStorePort } from "@open-qa-stack/domain";
import { instant, jsonOf, storedJson } from "../database/stored-values.ts";
import type { Kysely, Selectable } from "kysely";
import type { Database } from "../database/database.ts";
import type { SchedulesTable, StoreSchema } from "../database/schema.ts";

/** A row of the schedules as the schedule it holds, its empty columns left out. */
function scheduleOf({ id, name, time, day, campaign_id, environment, paths, active, created_at, last_at, last_refusal }: Selectable<SchedulesTable>): Schedule {
  const files = jsonOf(paths);
  return {
    id,
    name,
    timing: { time, ...(day === null ? {} : { day }) },
    ...(campaign_id === null ? {} : { campaign: campaign_id }),
    ...(environment === null ? {} : { environment }),
    ...(files.length === 0 ? {} : { paths: files }),
    active: active === 1,
    createdAt: instant(created_at),
    ...(last_at === null ? {} : { last: { at: instant(last_at), ...(last_refusal === null ? {} : { refusal: last_refusal }) } }),
  };
}

/** The schedules of the instance, as its database keeps them. */
export class ScheduleStore implements ScheduleStorePort {
  readonly #database: Kysely<StoreSchema>;

  /** @param database - The database of the instance, with its migrations applied. */
  constructor(database: Database) {
    this.#database = database.kysely;
  }

  /** Keeps a schedule that was just made. */
  async add({ id, name, timing, campaign, environment, paths, active, createdAt }: Schedule): Promise<void> {
    await this.#database
      .insertInto("schedules")
      .values({
        id,
        name,
        time: timing.time,
        day: timing.day ?? null,
        campaign_id: campaign ?? null,
        environment: environment ?? null,
        paths: storedJson(paths ?? []),
        active: active ? 1 : 0,
        created_at: instant(createdAt),
        last_at: null,
        last_refusal: null,
      })
      .execute();
  }

  /** @returns The schedule of an identifier; `undefined` when none is kept under it. */
  async get(id: string): Promise<Schedule | undefined> {
    const row = await this.#database.selectFrom("schedules").selectAll().where("id", "=", id).executeTakeFirst();
    return row === undefined ? undefined : scheduleOf(row);
  }

  /** @returns Every schedule, the latest made first. */
  async list(): Promise<Schedule[]> {
    const rows = await this.#database.selectFrom("schedules").selectAll().orderBy("created_at", "desc").orderBy("id", "desc").execute();
    return rows.map(scheduleOf);
  }

  /** Pauses a schedule, or makes it active again. */
  async activate(id: string, active: boolean): Promise<void> {
    await this.#database
      .updateTable("schedules")
      .set({ active: active ? 1 : 0 })
      .where("id", "=", id)
      .execute();
  }

  /** Keeps the latest occurrence of a schedule, in place of the one before. */
  async occurred(id: string, { at, refusal }: ScheduleOccurrence): Promise<void> {
    await this.#database
      .updateTable("schedules")
      .set({ last_at: instant(at), last_refusal: refusal ?? null })
      .where("id", "=", id)
      .execute();
  }

  /** Forgets a schedule. */
  async remove(id: string): Promise<void> {
    await this.#database.deleteFrom("schedules").where("id", "=", id).execute();
  }
}
