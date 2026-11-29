import assert from "node:assert/strict";
import { createElement } from "react";
import type { OqasConfig } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { CharterCard, type ReadRules } from "../../src/configuration/charter-card.tsx";
import { CHARTER_RULES } from "./configured-instance.ts";
import { at, render, textOf } from "../render.ts";

/** What the draft says of the charter, unless a test says otherwise: one rule of the harness set aside, one of the team. */
const CHARTER: OqasConfig["charter"] = {
  disable: [{ rule: "PW-SHOT-01", reason: "The reporter takes them." }],
  add: [
    { id: "TEAM-TAG-01", statement: "Tag every test with its domain.", reason: "The nightly run selects by domain." },
    { id: "", statement: "", reason: "" },
  ],
};

/** The card, with a panel open or none, as HTML: the draft and the rules are those above unless a test gives others. */
const card = (hash = "#/configuration", given: { readonly charter?: OqasConfig["charter"]; readonly rules?: ReadRules } = {}): string =>
  render(
    createElement(CharterCard, {
      charter: "charter" in given ? given.charter : CHARTER,
      rules: "rules" in given ? given.rules : CHARTER_RULES,
      route: at(hash),
      footer: "Saved.",
    }),
  );

describe("the test charter of the configuration", () => {
  it("lists each rule of the harness, applied or set aside, then the rules of the team, each leading to its panel", () => {
    const text = textOf(card());
    assert.match(text, /^Charte de test · les règles que le concepteur et le relecteur appliquent à chaque test · 2 règles du harnais /);
    assert.match(text, /PW-WAIT-01 Wait on what the page shows, never a fixed time\. Appliquée /);
    assert.match(text, /PW-SHOT-01 End each step with a screenshot\. Écartée /);
    assert.match(text, /TEAM-TAG-01 Tag every test with its domain\. Règle de l’équipe Nouvelle règle Règle de l’équipe Ajouter une règle$/);
    assert.match(card(), /href="#\/configuration\?panel=rule%3APW-WAIT-01"/);
    assert.match(card(), /data-add="\/charter\/add" data-item="charterRule" data-panel="added-rule:2"/);
  });

  it("says while the rules are read, and when they could not be", () => {
    assert.match(textOf(card("#/configuration", { charter: undefined, rules: undefined })), /Lecture des règles de la charte… Ajouter une règle$/);
    assert.match(textOf(card("#/configuration", { rules: "failed" })), /Les règles de la charte n’ont pas pu être lues\./);
  });

  it("opens a rule applied with what it says, why, its source, and the button that sets it aside", () => {
    const html = card("#/configuration?panel=rule%3APW-WAIT-01");
    assert.match(
      textOf(html),
      /PW-WAIT-01 .*Wait on what the page shows, never a fixed time\. A fixed wait is either too short or too long\. Ce que dit la documentation de Playwright Écarter cette règle/,
    );
    const value = JSON.stringify([...CHARTER!.disable!, { rule: "PW-WAIT-01", reason: "" }]).replaceAll('"', "&quot;");
    assert.ok(html.includes(`data-set="/charter/disable" data-value="${value}"`));
    // A charter the draft leaves out sets the first rule aside alone.
    assert.ok(
      card("#/configuration?panel=rule%3APW-WAIT-01", { charter: undefined }).includes(
        `data-value="${JSON.stringify([{ rule: "PW-WAIT-01", reason: "" }]).replaceAll('"', "&quot;")}"`,
      ),
    );
  });

  it("opens a rule set aside with why, and the button that applies it again", () => {
    const html = card("#/configuration?panel=rule%3APW-SHOT-01");
    assert.match(html, /name="\/charter\/disable\/0\/reason"/);
    assert.match(textOf(html), /The reporter takes them\..*Appliquer de nouveau/);
    assert.match(html, /data-remove="\/charter\/disable\/0"/);
  });

  it("opens a rule of the team with its identifier, what it asks and why, and the button that removes it; nothing for one it does not hold", () => {
    const html = card("#/configuration?panel=added-rule%3A0");
    for (const field of ["id", "statement", "reason"]) assert.match(html, new RegExp(`name="/charter/add/0/${field}"`));
    assert.match(html, /data-remove="\/charter\/add\/0"/);
    assert.match(textOf(card("#/configuration?panel=added-rule%3A1")), /Nouvelle règle Identifiant/);
    assert.doesNotMatch(card("#/configuration?panel=added-rule%3A5"), /charter-panel-title/);
  });
});
