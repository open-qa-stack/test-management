import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { CampaignDetails, CampaignList } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { campaignHref, declaredEnvironments } from "../../src/campaigns/campaigns-paths.ts";
import { CampaignsScreen, isCampaignStatus, type PlanningState } from "../../src/campaigns/campaigns-screen.tsx";
import { linksOf, render, textOf } from "../render.ts";
import { OVERVIEWS } from "./campaigns-fixture.ts";

/** The screen of the campaigns, in the state given, as HTML. */
const screen = (
  state: PolledState<CampaignList>,
  environments: readonly string[] = ["local", "staging"],
  planning: PlanningState = { pending: false },
  tests?: number,
  planOpen?: boolean,
): string =>
  render(
    createElement(CampaignsScreen, {
      project: "lakeside-tests",
      state,
      environments,
      tests,
      planning,
      onPlan: () => undefined,
      ...(planOpen === undefined ? {} : { planOpen }),
    }),
  );

/** The panel the head of the page opens, as HTML. */
const panelOf = (html: string): string => html.slice(html.indexOf("<dialog"));

describe("the screen of the campaigns", () => {
  it("lists the campaigns, the latest planned first, each with its environment, how far it went, its state, and a link to it", () => {
    const html = screen({ value: { items: OVERVIEWS } });
    assert.match(
      textOf(html),
      /^Campagnes Planifier une campagne Les tests que vous choisissez, figés, et ce qu’a donné chacun à chaque lancement\. En cours 1 Planifiées 1 Campagne État Environnement Tests Avancement Verdict Tout le dépôt créée le 20 nov\.(?: 2026)? Planifiée local 0 test 3 tests choisis Recette 4\.2 créée le 20 nov\.(?: 2026)? En cours local 2 tests 1 \/ 2 joués 1 échec$/,
    );
    // Once a campaign exists, the head of the page leads to the form, which waits in its panel.
    assert.deepEqual(linksOf(html), [
      "#/campaigns?panel=plan",
      "#/campaigns?status=in_progress",
      "#/campaigns?status=planned",
      campaignHref("c2"),
      campaignHref("c1"),
    ]);
    assert.doesNotMatch(html, /<form|<dialog/);
    assert.match(html, /<span class="oq-text-ko">1 échec<\/span>/);
    assert.equal(campaignHref("c1"), "#/campaigns/view?id=c1");
  });

  it("plans another campaign in a panel the head of the page opens, under the steps of a campaign", () => {
    const html = render(
      createElement(CampaignsScreen, {
        project: "lakeside-tests",
        state: { value: { items: OVERVIEWS } },
        environments: ["local"],
        tests: 4,
        planning: { pending: false },
        onPlan: () => undefined,
        planOpen: true,
      }),
    );
    const panel = html.slice(html.indexOf("<dialog"));
    assert.match(panel, /^<dialog class="side-panel" aria-labelledby="campaigns-plan">/);
    assert.match(panel, /<a class="side-panel-close" href="#\/campaigns"/);
    assert.match(
      textOf(panel),
      /^Planifier une campagne Elle reste modifiable jusqu’à ce que ses tests soient figés\. 1 Un nom et un environnement C’est ce formulaire\. 2 Vous choisissez ses tests Parmi les 4 du dépôt\. .* Nom Environnement local En dire plus/,
    );
    // The form waits in the body of the panel, and the foot submits it.
    assert.match(panel, /<form id="campaign-plan"/);
    assert.match(
      panel,
      /<a class="oq-button oq-button-secondary" href="#\/campaigns">.*Annuler.*<button class="oq-button oq-button-primary" type="submit" form="campaign-plan">/,
    );
  });

  it("says the version, the days and who is in charge of a campaign when they were said", () => {
    const told = (details: CampaignDetails) => textOf(screen({ value: { items: [{ ...OVERVIEWS[1]!, ...details }] } }));
    assert.match(
      told({ targetVersion: "4.2", startsOn: "2026-12-01", endsOn: "2026-12-05", owner: "QA" }),
      / Recette 4\.2 du 1 au 5 déc\.(?: 2026)? · QA En cours local · 4\.2 2 tests /,
    );
    assert.match(told({ startsOn: "2026-11-28", endsOn: "2026-12-05" }), / du 28 nov\.(?: 2026)? au 5 déc\.(?: 2026)? En cours /);
    assert.match(told({ startsOn: "2026-12-01" }), / Recette 4\.2 à partir du 1 déc\.(?: 2026)? En cours /);
    assert.match(told({ endsOn: "2026-12-05" }), / Recette 4\.2 jusqu’au 5 déc\.(?: 2026)? En cours /);
  });

  it("narrows the table to the state the address asks, says how far each went, what came of it, and when it was closed", () => {
    const closed = {
      ...OVERVIEWS[1]!,
      id: "c3",
      status: "closed" as const,
      closedAt: "2026-11-29T10:00:00.000Z",
      counts: { passed: 2, failed: 0, flaky: 0, skipped: 0, not_run: 0 },
    };
    // A campaign with no test yet, and one that runs and has not failed nor passed yet.
    const empty = { ...OVERVIEWS[0]!, id: "c4", name: "Vide", counts: { passed: 0, failed: 0, flaky: 0, skipped: 0, not_run: 0 } };
    const halfway = { ...OVERVIEWS[1]!, id: "c5", name: "À mi-chemin", counts: { passed: 1, failed: 0, flaky: 0, skipped: 0, not_run: 1 } };
    const table = (status?: "closed") =>
      textOf(
        render(
          createElement(CampaignsScreen, {
            project: "lakeside-tests",
            state: { value: { items: [...OVERVIEWS, closed, empty, halfway] } },
            environments: [],
            tests: undefined,
            planning: { pending: false },
            onPlan: () => undefined,
            status,
          }),
        ),
      );
    assert.match(table(), / Recette 4\.2 clôturée le 29 nov\.(?: 2026)? Clôturée local 2 tests Tout passe /);
    assert.match(
      table(),
      / Vide créée le 20 nov\.(?: 2026)? Planifiée local 0 test Tests à choisir À mi-chemin créée le 20 nov\.(?: 2026)? En cours local 2 tests 1 \/ 2 joués$/,
    );
    assert.match(table(), / Tout le dépôt créée le 20 nov\.(?: 2026)? Planifiée local 0 test 3 tests choisis /);
    assert.match(table("closed"), /Verdict Recette 4\.2 clôturée le 29 nov\.(?: 2026)? Clôturée local 2 tests Tout passe$/);
    assert.ok(isCampaignStatus("closed"));
    assert.ok(!isCampaignStatus("done"));
    assert.ok(!isCampaignStatus(undefined));
  });

  it("plans a campaign from a name and an environment the configuration declares, its tests chosen next", () => {
    const html = panelOf(screen({ value: { items: [] } }, ["local", "staging"], { pending: false }, undefined, true));
    assert.match(
      textOf(html),
      / Nom Environnement local staging En dire plus \(facultatif\) Version visée Responsable Premier jour Dernier jour Objectif Annuler Planifier, puis choisir les tests$/,
    );
    assert.match(html, /<input class="oq-input" type="text" required="" maxLength="200" placeholder="Recette 4\.2" id="[^"]+" name="name"\/>/);
    assert.match(html, /<select class="oq-input" id="[^"]+" name="environment">/);
    assert.match(
      panelOf(screen({ value: { items: [] } }, [], { pending: false }, undefined, true)),
      /<input class="oq-input" type="text" required="" id="[^"]+" name="environment"\/>/,
    );
  });

  it("tells how a campaign is made before the first, among how many tests of the repository once the instance said", () => {
    const steps = (tests?: number) => textOf(screen({ value: { items: [] } }, ["local"], { pending: false }, tests));
    assert.match(
      steps(),
      / Aucune campagne pour l’instant Une campagne rassemble les tests que vous choisissez, figés quand elle est prête\. Elle garde le résultat de chacun à chaque lancement\. Planifier une campagne 1 Un nom et un environnement Par exemple « Recette v5 · local » 2 Vous choisissez ses tests Parmi les tests du dépôt\. 3 Elle est figée, puis lancée Chaque lancement garde chaque résultat$/,
    );
    assert.match(steps(41), / Parmi les 41 du dépôt\. /);
    assert.match(steps(1), / Parmi le test du dépôt\. /);
    assert.match(screen({ value: { items: [] } }), /<ol class="oq-steps oq-steps-cards"/);
    assert.doesNotMatch(screen({ value: { items: [] } }), /<form|<dialog/);
    // Once there is a campaign, the list takes the place of the steps.
    const listed = textOf(screen({ value: { items: OVERVIEWS } }));
    assert.doesNotMatch(listed, /Aucune campagne pour l’instant|Un nom et un environnement/);
  });

  it("says the planning goes on, and why the instance refused it", () => {
    assert.match(textOf(screen({ value: { items: [] } }, ["local"], { pending: true }, undefined, true)), /Annuler Planification…$/);
    assert.match(
      textOf(screen({ value: { items: [] } }, ["local"], { pending: false, refusal: "Refusé." }, undefined, true)),
      /Refusé\. Annuler Planifier, puis choisir les tests$/,
    );
  });

  it("says it reads the campaigns until the instance answered, and why it could not", () => {
    assert.match(textOf(screen({})), /Lecture des campagnes Elles apparaissent dès que l’instance a répondu\.$/);
    assert.match(textOf(screen({ unread: "Down." })), /Lecture des campagnes Down\.$/);
  });
});

describe("the environments a campaign may run against", () => {
  it("are those the revision in force declares, each once, and none without a revision", () => {
    const application = (names: string[]) => ({ environments: names.map((name) => ({ name })) });
    const revision = { document: { applications: [application(["local", "staging"]), application(["local"])] } };
    assert.deepEqual(declaredEnvironments({ revision } as never), ["local", "staging"]);
    assert.deepEqual(declaredEnvironments({}), []);
  });
});
