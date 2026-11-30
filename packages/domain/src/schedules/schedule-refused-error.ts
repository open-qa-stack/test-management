/** A schedule that cannot be made as asked, or a change it cannot take. Its message says why, and what to do. */
export class ScheduleRefusedError extends Error {
  /** @param message - Why, and what to do. */
  constructor(message: string) {
    super(message);
    this.name = "ScheduleRefusedError";
  }
}
