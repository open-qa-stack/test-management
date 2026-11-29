import type { CharterRuleView } from "@open-qa-stack/domain";
import { DEFAULT_CHARTER } from "@open-qa-stack/harness";

/**
 * The rules of the default test charter, which the designer and the reviewer apply unless the configuration sets one
 * aside: what a team reads before it changes the charter, under `charter` of the configuration.
 */
export class CharterRules {
  /** @returns Each rule of the default charter, in its order, without its example. */
  list(): CharterRuleView[] {
    return DEFAULT_CHARTER.map(({ id, statement, rationale, source }) => ({ id, statement, rationale, source }));
  }
}
