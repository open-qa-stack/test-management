/** Decides whether the gateway may serve the next model request. */
export interface RequestGate {
  /** Records that a model call is about to start; it may stop the task. */
  startIteration(): void;
  /** Whether the task is stopped, in which case no model call is served. */
  readonly stopped: boolean;
  /**
   * Records the tokens a model call used, when the model reported them.
   *
   * @param input - Tokens sent to the model.
   * @param output - Tokens the model produced.
   */
  countTokens?(input: number, output: number): void;
  /**
   * Records the tokens of a model call the model server read from its cache, which it counts among those sent.
   *
   * @param tokens - Tokens read from the cache; `0` for a call that read none.
   */
  countCachedTokens?(tokens: number): void;
  /**
   * Records the tokens of a model call the model server wrote to its cache.
   *
   * @param tokens - Tokens written to the cache; `0` for a call that wrote none.
   */
  countCacheWriteTokens?(tokens: number): void;
  /**
   * Records the tokens of the images a model call carries, which models leave out of what they report.
   *
   * @param tokens - Tokens of the images, as `imageTokens` counts them; `0` for a call without one.
   */
  countImageTokens?(tokens: number): void;
}
