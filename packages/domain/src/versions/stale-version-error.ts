/**
 * Raised when a decision is made from a version of a test to review, or of a defect, that another decision replaced
 * since: the decision is not applied, and the client reads where it stands again.
 */
export class StaleVersionError extends Error {
  /** The version the decision was made from. */
  readonly read: number;
  /** The version that stands. */
  readonly current: number;

  /**
   * @param what - What was decided of and where it stands now, such as `The defect D-3 is fixed`.
   * @param read - The version the decision was made from.
   * @param current - The version that stands.
   */
  constructor(what: string, read: number, current: number) {
    super(`${what} now, at version ${current}: the decision was made from version ${read}. Read it again, then decide.`);
    this.name = "StaleVersionError";
    this.read = read;
    this.current = current;
  }
}
