/** A rule of the default test charter, as a client reads it: what a person decides to keep or to set aside. */
export interface CharterRuleView {
  /** Stable identifier, cited by the reviewer, such as `PW-WAIT-01`. */
  readonly id: string;
  /** What a test must or must not do. */
  readonly statement: string;
  /** Why the rule holds. */
  readonly rationale: string;
  /** Page of the Playwright documentation the rationale relies on. */
  readonly source: string;
}

/** The rules of the default test charter, as a client reads them. */
export interface CharterRuleList {
  /** Each rule, in the order of the charter. */
  readonly items: readonly CharterRuleView[];
}
