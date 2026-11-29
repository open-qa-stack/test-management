/** Thrown when a failure cannot be qualified: what is asked is not valid, or the execution has no such failed test. */
export class QualificationRefusedError extends Error {
  /** @param message - Why, and what can be done instead. */
  constructor(message: string) {
    super(message);
    this.name = "QualificationRefusedError";
  }
}
