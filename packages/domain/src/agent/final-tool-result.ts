/**
 * What a tool returns when its result ends the turn: the agent handed in what the session was for, and the
 * model is not called again to say so.
 *
 * @remarks
 * The runtime reports the value as the result of the call, then ends the turn as one the agent ended itself.
 * The model never reads the value: in a later turn of the same session, it reads that the call was interrupted,
 * as it does of the calls it made beside it.
 */
export class FinalToolResult {
  /** What the events of the session report as the result of the call. */
  public readonly value: unknown;

  /** @param value - What the events of the session report as the result of the call. */
  public constructor(value: unknown) {
    this.value = value;
  }
}
