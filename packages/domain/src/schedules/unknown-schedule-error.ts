/** A schedule asked for that the instance does not keep. */
export class UnknownScheduleError extends Error {
  /** @param id - The identifier asked for. */
  constructor(id: string) {
    super(`The instance keeps no schedule ${id}.`);
    this.name = "UnknownScheduleError";
  }
}
