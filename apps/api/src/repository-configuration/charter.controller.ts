import { Controller, Get, Header } from "@nestjs/common";
import { CharterRules } from "@open-qa-stack/engine";
import type { CharterRuleList } from "@open-qa-stack/domain/sessions";

/** `GET /configuration/charter`: the rules of the default test charter, which the configuration may set aside or add to. */
@Controller("configuration/charter")
export class CharterController {
  readonly #rules: CharterRules;

  constructor(rules: CharterRules) {
    this.#rules = rules;
  }

  /** @returns Each rule of the default charter, as the items of a list which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  list(): CharterRuleList {
    return { items: this.#rules.list() };
  }
}
