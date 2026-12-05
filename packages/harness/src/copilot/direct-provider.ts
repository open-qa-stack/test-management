/**
 * A server of models the runtime of the agents calls itself, with no gateway between: the API of Anthropic, which
 * the SDK speaks natively, with its prompt cache.
 */
export interface DirectProvider {
  /** How the SDK speaks to the server. */
  readonly type: "anthropic";
  /** The address of the API, such as `https://api.anthropic.com`; the SDK adds the path of each request. */
  readonly baseUrl: string;
  /** The key of the provider, which the runtime sends with each request; none for a server that needs none. */
  readonly apiKey?: string;
}

/** How a failure of a session names the provider it called. */
export const DIRECT_PROVIDER_NAMES: Readonly<Record<DirectProvider["type"], string>> = { anthropic: "Anthropic" };
