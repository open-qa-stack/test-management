import type { Schedule, ScheduleOccurrence, ScheduleStorePort } from "@open-qa-stack/domain";

/** The schedules, kept in memory as the database keeps them. */
export class MemoryScheduleStore implements ScheduleStorePort {
  #schedules: Schedule[] = [];

  add(schedule: Schedule): Promise<void> {
    this.#schedules.push(schedule);
    return Promise.resolve();
  }

  get(id: string): Promise<Schedule | undefined> {
    return Promise.resolve(this.#schedules.find((schedule) => schedule.id === id));
  }

  list(): Promise<Schedule[]> {
    return Promise.resolve(this.#schedules.toReversed());
  }

  activate(id: string, active: boolean): Promise<void> {
    this.#change(id, (schedule) => ({ ...schedule, active }));
    return Promise.resolve();
  }

  occurred(id: string, last: ScheduleOccurrence): Promise<void> {
    this.#change(id, (schedule) => ({ ...schedule, last }));
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.#schedules = this.#schedules.filter((schedule) => schedule.id !== id);
    return Promise.resolve();
  }

  #change(id: string, change: (schedule: Schedule) => Schedule): void {
    this.#schedules = this.#schedules.map((schedule) => (schedule.id === id ? change(schedule) : schedule));
  }
}
