/** What a resynchronisation of the test repository brought into the database of the instance. */
export interface RepositorySyncReport {
  /** How many runs of the repository were kept as executions. */
  readonly runs: number;
  /** How many executions kept without their steps gained those their report tells. */
  readonly executions: number;
  /** How many blocks the catalogue read again holds. */
  readonly blocks: number;
  /** How many tests the repository lists, read again. */
  readonly tests: number;
}
