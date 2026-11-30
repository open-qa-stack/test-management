import type { Schedule, ScheduleOccurrence } from "./schedule.ts";

/** The port of the store of the schedules: what the operations on schedules ask of what keeps them, whatever keeps them. */
export interface ScheduleStorePort {
  /** Keeps a schedule that was just made, under an identifier no other one has. */
  add(schedule: Schedule): Promise<void>;

  /** @returns The schedule of an identifier; `undefined` when it keeps none under it. */
  get(id: string): Promise<Schedule | undefined>;

  /** @returns Every schedule, the latest made first. */
  list(): Promise<Schedule[]>;

  /**
   * Pauses a schedule, or makes it active again.
   *
   * @param id - The identifier of the schedule.
   * @param active - Whether it is active.
   */
  activate(id: string, active: boolean): Promise<void>;

  /**
   * Keeps the latest occurrence of a schedule, in place of the one before.
   *
   * @param id - The identifier of the schedule.
   * @param occurrence - When it came, and why it launched nothing when it did not.
   */
  occurred(id: string, occurrence: ScheduleOccurrence): Promise<void>;

  /** Forgets a schedule: the executions it launched keep its identifier. */
  remove(id: string): Promise<void>;
}
