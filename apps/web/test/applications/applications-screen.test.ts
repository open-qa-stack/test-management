import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { LastVerdict, OqasConfig, RepositoryTest } from "@open-qa-stack/domain/sessions";
import { outcomesByApplication } from "../../src/applications/application-outcomes.ts";
import type { ApplicationControls } from "../../src/applications/application-screen.tsx";
import { ApplicationsScreen } from "../../src/applications/applications-screen.tsx";
import { configurationAfter, INITIAL_CONFIGURATION, type ConfigurationState } from "../../src/configuration/configuration-state.ts";
import { parseRoute } from "../../src/routing/route.ts";
import { linksOf, render, textOf } from "../render.ts";
import { BARE, DOCUMENT, REVISIONS, VIEW } from "../configuration/configuration-fixture.ts";
import { UNCALLED_CONTROLS } from "../configuration/uncalled-controls.ts";

/** What the person does on the screens, which a static rendering never calls. */
const CONTROLS: ApplicationControls = {
  drop: () => assert.fail("no application is removed"),
  edit: UNCALLED_CONTROLS,
};

/** The draft once the instance told a configuration in force. */
const told = (document: OqasConfig = DOCUMENT): ConfigurationState =>
  configurationAfter(INITIAL_CONFIGURATION, { type: "read", view: { ...VIEW, revision: { ...VIEW.revision!, document } }, revisions: REVISIONS });

/** The screen of an address in a state, as HTML. */
const screen = (hash: string, state: ConfigurationState = told()): string =>
  render(createElement(ApplicationsScreen, { project: "shop-tests", route: parseRoute(hash), state, controls: CONTROLS }));

describe("the applications of the project", () => {
  it("says it reads the configuration until the instance told it, and why it could not", () => {
    assert.equal(
      textOf(screen("#/applications", INITIAL_CONFIGURATION)),
      "Applications Lecture de la configuration Elle apparaît dès que l’instance a répondu.",
    );
    assert.match(textOf(screen("#/applications", { ...INITIAL_CONFIGURATION, unread: "Down." })), /Lecture de la configuration Down\.$/);
  });

  it("leads an instance without a configuration to set it up", () => {
    const html = screen("#/applications", configurationAfter(INITIAL_CONFIGURATION, { type: "read", view: { file: "missing" }, revisions: [] }));
    assert.match(textOf(html), /Aucune configuration pour l’instant Configurez le projet : ses applications se déclarent au démarrage\. Configurer le projet$/);
    assert.deepEqual(linksOf(html).at(-1), "#/configuration");
  });

  it("lists the applications of the configuration in force, each leading to its page, and leads to the page that adds one", () => {
    const html = screen("#/applications");
    assert.match(
      textOf(html),
      /^Applications Les applications que testent les agents, chacune avec ses environnements et ses API\. Ajouter une application Shop shop Interface web et API Environnements 1 · \w+ API 1 Connaissances 8 Comptes de test 1$/,
    );
    assert.ok(linksOf(html).includes("#/applications/shop"));
    assert.ok(linksOf(html).includes("#/applications?add=application"));
    assert.doesNotMatch(html, /name="\/applications\//);
    const bare = screen(
      "#/applications",
      told({ ...BARE, applications: [{ ...BARE.applications[0]!, authentication: { method: "none" }, environments: [{ name: "local" }] }] }),
    );
    assert.match(textOf(bare), /Application 1 Interface web Environnements 1 · local API 0 Connaissances 0 Comptes de test Aucun$/);
  });

  it("tells how the tests of each application came out, with a light on its picture once they ran", () => {
    const outcomes = new Map([["shop", { passed: 3, failed: 1, notRun: 2 }]]);
    const html = render(
      createElement(ApplicationsScreen, { project: "shop-tests", route: parseRoute("#/applications"), state: told(), controls: CONTROLS, outcomes }),
    );
    assert.match(textOf(html), /Shop shop Interface web et API 3 \/ 6 tests réussis · 1 échoué Environnements/);
    assert.match(html, /role="img" aria-label="3 réussis, 1 échoués, 2 jamais exécutés"/);
    assert.match(html, /oq-monogram-light oq-monogram-light-ko/);
    const green = render(
      createElement(ApplicationsScreen, {
        project: "shop-tests",
        route: parseRoute("#/applications"),
        state: told(),
        controls: CONTROLS,
        outcomes: new Map([["shop", { passed: 1, failed: 0, notRun: 0 }]]),
      }),
    );
    assert.match(textOf(green), /1 \/ 1 test réussi Environnements/);
    assert.match(green, /oq-monogram-light-ok/);
    const never = render(
      createElement(ApplicationsScreen, {
        project: "shop-tests",
        route: parseRoute("#/applications"),
        state: told(),
        controls: CONTROLS,
        outcomes: new Map([["shop", { passed: 0, failed: 0, notRun: 2 }]]),
      }),
    );
    assert.doesNotMatch(never, /oq-monogram-light/);
    assert.match(textOf(never), /0 \/ 2 tests réussis Environnements/);
  });

  it("counts the outcomes of each application from the last verdict of each of its tests, a flaky pass as a pass", () => {
    const test = (path: string, applications: readonly string[]) => ({ path, title: path, applications }) as unknown as RepositoryTest;
    const verdict = (path: string, outcome: LastVerdict["verdict"]) => ({ path, title: path, verdict: outcome }) as unknown as LastVerdict;
    const outcomes = outcomesByApplication(
      [test("a", ["shop"]), test("b", ["shop", "stock"]), test("c", ["shop"]), test("d", ["stock"])],
      [verdict("a", "passed"), verdict("b", "failed"), verdict("d", "flaky")],
    );
    assert.deepEqual(Object.fromEntries(outcomes), { shop: { passed: 1, failed: 1, notRun: 1 }, stock: { passed: 1, failed: 1, notRun: 0 } });
  });

  it("shows an application, and the application the person adds, in a sheet over the list", () => {
    assert.match(
      textOf(screen("#/applications/shop")),
      /^Applications Les applications .* Comptes de test 1 Shop Ce que les agents savent de l’application Shop /,
    );
    assert.match(textOf(screen("#/applications?add=application")), / Nouvelle application Ce que les agents savent de l’application$/);
    assert.doesNotMatch(screen("#/applications"), /<dialog/, "the list alone opens no sheet");
  });
});
