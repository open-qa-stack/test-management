/**
 * Runs the tool calls of one session one after the other, in the order they came.
 *
 * @remarks
 * A model may write several calls in one turn, and they are handed over together: run at once, a click
 * could land before the text typed for it, and what each call reports would not be what the model did.
 * Each call starts once the one before it settled, whatever that gave. Once a call ended the turn, those
 * that wait behind it do not run; the queue takes calls again when it is empty.
 */
export class CallQueue {
  /** Settles when the last call taken did, whatever it gave. */
  private last: Promise<unknown> = Promise.resolve();
  /** How many calls were taken and have not settled. */
  private waiting = 0;
  /** Whether a call ended the turn while others wait. */
  private halted = false;

  /**
   * Takes a call, and runs it once every call taken before it settled.
   *
   * @param call - The call.
   * @param skipped - What the call gives when the turn ended before it could run.
   * @returns What the call gave, or `skipped`.
   */
  public run<T>(call: () => Promise<T>, skipped: T): Promise<T> {
    this.waiting += 1;
    const done = this.last
      .then(() => (this.halted ? skipped : call()))
      .finally(() => {
        this.waiting -= 1;
        if (this.waiting === 0) this.halted = false;
      });
    this.last = done.catch(() => undefined);
    return done;
  }

  /** Leaves the calls that wait without running them: the turn ended. */
  public halt(): void {
    this.halted = true;
  }
}
