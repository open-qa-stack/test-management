/** No browser of the instance is open under the identifier given: it was closed, or the instance started again. */
export class UnknownBrowserError extends Error {
  /** @param id - The identifier given. */
  constructor(id: string) {
    super(`No browser of the instance is open under ${id}: it was closed, or the instance started again.`);
    this.name = "UnknownBrowserError";
  }
}

/** The instance keeps no recording under the identifier given. */
export class UnknownRecordingError extends Error {
  /** @param id - The identifier given. */
  constructor(id: string) {
    super(`The instance keeps no recording under ${id}.`);
    this.name = "UnknownRecordingError";
  }
}

/** A request on a browser of the instance that cannot be done, with what to do instead. */
export class BrowsingRefusedError extends Error {
  /** @param message - What cannot be done, and what to do instead. */
  constructor(message: string) {
    super(message);
    this.name = "BrowsingRefusedError";
  }
}
