import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { MemoryList } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { applicationIds, nameApplications } from "../../src/applications/application-names.ts";
import { closedOf, FIRST_LINES, memoryHref, memoryPlaceOf } from "../../src/memory/memory-paths.ts";
import { MemoryScreen, type MemoryControls } from "../../src/memory/memory-screen.tsx";
import { parseRoute } from "../../src/routing/route.ts";
import { linksOf, render, textOf } from "../render.ts";
import { MEMORY } from "./memory-fixture.ts";

/** The screen of an address, with what the instance told, as HTML. */
const screen = (hash: string, memory: PolledState<MemoryList> = { value: MEMORY }, controls?: MemoryControls): string =>
  render(
    createElement(MemoryScreen, { project: "lakeside-tests", place: memoryPlaceOf(parseRoute(hash)), memory, ...(controls === undefined ? {} : { controls }) }),
  );

/** What the person does on the screen, which a static rendering never calls. */
const CONTROLS: MemoryControls = {
  save: () => assert.fail("nothing is saved"),
  search: () => assert.fail("nothing is searched"),
  toggle: () => assert.fail("nothing is set aside"),
  pending: false,
};

describe("the place of the memory in the address", () => {
  it("keeps the words searched, trimmed, and none when there are none", () => {
    assert.deepEqual(memoryPlaceOf(parseRoute("#/memory?q=%20risk%20")), { view: "active", search: "risk" });
    assert.deepEqual(memoryPlaceOf(parseRoute("#/memory?q=%20")), { view: "active" });
    assert.equal(memoryHref({ view: "active", search: "risk" }), "#/memory?q=risk");
  });

  it("is the active lines of every type without a panel by default, and is written back the same", () => {
    assert.deepEqual(memoryPlaceOf(parseRoute("#/memory")), { view: "active" });
    assert.deepEqual(memoryPlaceOf(parseRoute("#/memory?view=other&type=other&panel=")), { view: "active" });
    const place = memoryPlaceOf(parseRoute("#/memory?view=inactive&type=correction&panel=l2"));
    assert.deepEqual(place, { view: "inactive", type: "correction", panel: "l2" });
    assert.equal(memoryHref(place), "#/memory?view=inactive&type=correction&panel=l2");
    assert.equal(memoryHref({ view: "active" }), "#/memory");
    // Every line shows once asked, and closing a panel keeps it so.
    const all = memoryPlaceOf(parseRoute("#/memory?type=inferred&shown=all&panel=m1"));
    assert.deepEqual(all, { view: "active", type: "inferred", panel: "m1", all: true });
    assert.equal(memoryHref(closedOf(all)), "#/memory?type=inferred&shown=all");
  });
});

describe("the memory of the agents", () => {
  it("says it is read until the instance told it, and why it could not", () => {
    assert.equal(textOf(screen("#/memory", {})), "Mémoire Lecture de la mémoire Elle apparaît dès que l’instance a répondu.");
    assert.match(textOf(screen("#/memory", { unread: "L’instance ne répond pas." })), /Lecture de la mémoire L’instance ne répond pas\.$/);
    assert.match(
      textOf(screen("#/memory", { value: MEMORY, unread: "L’instance ne répond pas." })),
      /^Mémoire Ce que les agents relisent .* en travaillant\. Ajouter une consigne Actives 2 Mises de côté 1 L’instance ne répond pas\. Tous les types/,
    );
  });

  it("lists the lines of a view, narrowed to a type, each with where it comes from and the link that adjusts it", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const active = screen("#/memory");
    assert.match(
      textOf(active),
      /Actives 2 Mises de côté 1 Tous les types Consignes 1 Corrections Refus Déduites 1 Consigne Policy Management · Conception \(concepteur, relecteurs\) Ajuster Mettre de côté Create the customers by the API, never by the screens\. \d+ \S+(?: \d{4})? à \d\d:\d\d Déduite quotes repère d’écran Ajuster Mettre de côté The quote screens bear data-testid in quote-\*\. Noté par un agent · .*$/,
    );
    assert.match(active, /<nav class="oq-tabs" aria-label="Vues de la mémoire"><a class="oq-tab" href="#\/memory" aria-current="page">Actives/);
    assert.match(
      active,
      /<button type="button" class="btn ghost sm" value="l1" aria-label="Mettre de côté « Create the customers by the API, never by the screens\. »" disabled="">/,
    );
    assert.ok(linksOf(active).includes("#/memory?panel=l1"));
    assert.ok(linksOf(active).includes("#/memory?panel=add"));
    assert.match(
      textOf(screen("#/memory?view=inactive")),
      /Correction Tout le projet · Tout Ajuster Reprendre Use the policy of Max Mustermann as reference data\. /,
    );
    // The type is chosen among filters, each a link that keeps the view and the words.
    assert.match(
      screen("#/memory?type=inferred"),
      /<a class="oq-filter" href="#\/memory\?type=inferred" aria-current="true">Déduites<span class="oq-filter-count">1<\/span><\/a>/,
    );
    assert.ok(linksOf(screen("#/memory?view=inactive&q=use")).includes("#/memory?view=inactive&type=correction&q=use"));
    assert.doesNotMatch(textOf(screen("#/memory?type=inferred")), /Create the customers/);
    assert.match(textOf(screen("#/memory?type=correction")), /Aucune leçon active Les leçons viennent de vos consignes/);
    // Words typed narrow the view to the lines that hold them, whatever their case, and stay in the links of the views.
    const searched = screen("#/memory?q=CUSTOMERS");
    assert.match(textOf(searched), /Create the customers by the API/);
    assert.doesNotMatch(textOf(searched), /The quote screens/);
    assert.match(searched, /<input type="search" aria-label="Chercher" placeholder="Chercher" readOnly="" value="CUSTOMERS"\/>/);
    assert.ok(linksOf(searched).includes("#/memory?view=inactive&q=CUSTOMERS"));
    nameApplications([]);
  });

  it("shows the first lines of a view, then the others once asked", () => {
    const many = {
      ...MEMORY,
      items: Array.from({ length: FIRST_LINES + 3 }, (_, index) => ({ ...MEMORY.items[0]!, id: `n${index}`, text: `Line ${index}.` })),
    };
    const first = screen("#/memory", { value: many });
    assert.equal((first.match(/role="listitem"/g) ?? []).length, FIRST_LINES);
    assert.match(textOf(first), /Afficher les 3 autres$/);
    assert.ok(linksOf(first).includes("#/memory?shown=all"));
    const all = screen("#/memory?shown=all", { value: many });
    assert.equal((all.match(/role="listitem"/g) ?? []).length, FIRST_LINES + 3);
    assert.doesNotMatch(textOf(all), /Afficher/);
    const one = { ...many, items: many.items.slice(0, FIRST_LINES + 1) };
    assert.match(textOf(screen("#/memory", { value: one })), /Afficher l’autre$/);
  });

  it("adds an instruction and adjusts a lesson in a panel, the scope, the work and the activity with it, and only the text and the activity of what an agent noted", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    assert.deepEqual(applicationIds(), ["policy-management"]);
    const added = screen("#/memory?panel=add", { value: MEMORY }, CONTROLS);
    assert.match(
      textOf(added),
      /Nouvelle consigne Ce que les agents doivent retenir Formulez une règle.* Portée Projet · toutes les applications Application · Policy Management S’applique à Conception \(concepteur, relecteurs\) Découverte \(cartographe\) Tout Active Mise de côté, .* Annuler Enregistrer$/,
    );
    assert.match(added, /<input type="radio" name="target" checked="" value="design"\/>/);
    assert.match(added, /name="active" checked=""/);
    const adjusted = screen("#/memory?view=inactive&panel=l2", { value: MEMORY }, { ...CONTROLS, refusal: "Non." });
    assert.match(
      textOf(adjusted),
      /Ajuster une leçon 27 nov\.(?: 2026)? à 09:00 Correction Ce que les agents doivent retenir Use the policy of Max Mustermann as reference data\. .* Non\. Annuler Enregistrer$/,
    );
    assert.match(adjusted, /<input type="radio" name="target" checked="" value="all"\/>/);
    assert.doesNotMatch(adjusted, /name="active" checked/);
    assert.match(adjusted, /<a class="side-panel-close" href="#\/memory\?view=inactive"/);
    const noted = textOf(screen("#/memory?panel=m1", { value: MEMORY }, CONTROLS));
    assert.match(noted, /Ajuster une leçon Noté par un agent · 26 nov\.(?: 2026)? à 08:00 Déduite Ce que les agents doivent retenir The quote screens/);
    assert.doesNotMatch(noted, /Portée|S’applique à/);
    assert.match(screen("#/memory?panel=add", { value: MEMORY }, { ...CONTROLS, pending: true }), /disabled="">Enregistrement…<\/button>/);
    // A refusal with no panel open, as that of an activity switched from the list, is told over the list.
    assert.match(
      screen("#/memory", { value: MEMORY }, { ...CONTROLS, refusal: "Non." }),
      /<p class="memory-refusal small" role="alert">Non\.<\/p><div class="memory-filters">/,
    );
    assert.doesNotMatch(
      screen("#/memory?panel=add", { value: MEMORY }, { ...CONTROLS, refusal: "Non." }),
      /role="alert">Non\.<\/p><div class="memory-filters">/,
    );
    assert.match(screen("#/memory?panel=add"), /<button type="submit" form="memory-panel" class="btn primary" disabled="">/);
    assert.doesNotMatch(screen("#/memory?panel=nowhere"), /<dialog/);
    nameApplications([]);
  });
});
