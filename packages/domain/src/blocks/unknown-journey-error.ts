/** Thrown when the catalogue of the blocks holds no journey at a path. */
export class UnknownJourneyError extends Error {
  /** @param path - The path asked for. */
  constructor(path: string) {
    super(`The catalogue of the blocks holds no journey at ${path}.`);
    this.name = "UnknownJourneyError";
  }
}
