import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { CampaignProgress, ListedDefect, RepositoryTest, TestLaunch } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { EVERY_TEST } from "../../src/campaigns/campaign-composition.ts";
import { CampaignScreen, launchScopeOf, type CampaignGesture, type GestureState } from "../../src/campaigns/campaign-screen.tsx";
import { resultHref } from "../../src/executions/executions-paths.ts";
import { elementsOf, render, textOf } from "../render.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { PLANNED, POLICY, PROGRESS, QUOTE, RUNNING } from "./campaigns-fixture.ts";

/** The screen of a campaign, in the state given, as HTML. */
const screen = (state: PolledState<CampaignProgress>, gestures: GestureState = {}, launch?: TestLaunch): string =>
  render(
    createElement(CampaignScreen, {
      project: "lakeside-tests",
      id: "c1",
      state,
      gestures,
      onGesture: () => undefined,
      ...(launch === undefined ? {} : { launch }),
    }),
  );

/** The labels of the buttons of a page. */
const buttons = (html: string): string[] =>
  [...html.matchAll(/<button[^>]*>(?:<span class="oq-button-label">)?([^<]*)(?:<\/span>)?<\/button>/g)].map((match) => match[1]!);

/** A campaign whose every test passed. */
const PASSED: CampaignProgress = {
  ...PROGRESS,
  results: PROGRESS.results.map((result) => ({ ...result, verdict: "passed", execution: "e2", ranAt: "2026-11-20T09:00:00.000Z" })),
};

/** A defect reported of the test that failed, which keeps the campaign from passing. */
const DEFECT: ListedDefect = {
  id: "D-3",
  title: "The quote answers nothing",
  severity: "S2",
  description: "",
  test: QUOTE,
  execution: "e1",
  status: "open",
  openedAt: "2026-11-20T09:00:00.000Z",
  version: 1,
  stage: "open",
  blocks: [{ id: "c1", name: "Recette 4.2" }],
};

describe("the screen of a campaign", () => {
  it("tells under its name its state, where it runs, its days and who answers for it, then how far it went and what keeps it from passing", () => {
    const told = { ...RUNNING, targetVersion: "4.2", startsOn: "2026-12-01", endsOn: "2026-12-05", owner: "QA" };
    const html = screen({ value: { ...PROGRESS, campaign: told } });
    assert.match(
      textOf(html),
      /^Campagnes lakeside-tests \/ Campagnes \/ Recette 4\.2 Recette 4\.2 Tout relancer En cours local · 4\.2 du 1 au 5 déc\.(?: 2026)? QA /,
    );
    assert.match(textOf(html), / Avancement 1 \/ 2 joués 1 échec 1 non joué Bloquants Non qualifié Answer an insurance quote Tests de la campagne /);
    assert.match(html, /<span class="oq-score"><span class="oq-score-value">1<\/span><span class="oq-score-note">\/ 2 joués<\/span><\/span>/);
    assert.match(html, /role="img" aria-label="1 \/ 2 joués"/);
  });

  it("lists each test, the failures first, with the defect that blocks it, its applications and when it ran, leading to its result", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const html = render(
      createElement(CampaignScreen, {
        project: "lakeside-tests",
        id: "c1",
        state: { value: PROGRESS },
        gestures: {},
        onGesture: () => undefined,
        tests: [{ ...QUOTE, steps: [], tags: [], applications: ["policy-management"] }],
        defects: [DEFECT],
      }),
    );
    nameApplications([]);
    assert.match(
      textOf(html),
      / Tests de la campagne 2 tests figés le 20 nov\.(?: 2026)? Lancer le test non joué Relancer l’échec Échoué Answer an insurance quote Anomalie D-3 · S2 · empêche de passer Policy Management 20 nov\.(?: 2026)? à \d\d:\d\d Non joué Display the detail of a policy non joué Cycle de vie /,
    );
    assert.match(textOf(html), / Bloquants S2 The quote answers nothing D-3 · à traiter /);
    assert.match(html, /<b title="apps\/policy-management\/tests\/insurance-quotes\/quote-answer\.spec\.ts">Answer an insurance quote<\/b>/);
    assert.ok(html.includes(`href="${resultHref("e1", QUOTE.path).replaceAll("&", "&amp;")}"`));
    assert.doesNotMatch(html, new RegExp(`href="[^"]*${encodeURIComponent(POLICY.path)}`));
  });

  it("draws its life across a card, the step it is at marked, each with the day it was reached, then what closes it", () => {
    const html = screen({ value: PROGRESS });
    assert.match(
      textOf(html),
      / Cycle de vie Planifiée 20 nov\.(?: 2026)? Prête 20 nov\.(?: 2026)? · 2 tests En cours Clôturée quand vous le décidez Clôturer$/,
    );
    assert.match(html, /<li class="campaign-life-current" aria-current="step">/);
    const closed = screen({ value: { ...PASSED, campaign: { ...RUNNING, status: "closed", closedAt: "2026-11-21T10:00:00.000Z" } } });
    assert.match(textOf(closed), / Clôturée 21 nov\.(?: 2026)?$/);
    assert.doesNotMatch(closed, /aria-current="step"/);
  });

  it("tells no day its tests were fixed when the campaign does not keep it, and no test when it holds none", () => {
    const { readyAt: _kept, ...undated } = RUNNING;
    const empty = textOf(screen({ value: { campaign: undated, results: [] } }));
    assert.match(empty, / Aucun test Aucun test n’est choisi pour cette campagne\. /);
    assert.match(empty, / Planifiée 20 nov\.(?: 2026)? Prête En cours /);
    assert.match(textOf(screen({ value: { ...PROGRESS, campaign: undated } })), / Tests de la campagne 2 tests /);
  });

  it("offers what the state of the campaign allows: fix its tests, launch them, launch them all again, nothing once closed", () => {
    const planned = screen({ value: { campaign: PLANNED, results: [] } });
    assert.deepEqual(buttons(planned), []);
    assert.match(textOf(planned), /Planifiée Planifiée le 20 nov\.(?: 2026)? Environnement local Aucun test Aucun test n’est choisi pour cette campagne\.$/);
    assert.deepEqual(buttons(screen({ value: { ...PROGRESS, campaign: { ...RUNNING, status: "ready" } } })), ["Lancer les tests"]);
    assert.deepEqual(buttons(screen({ value: PASSED })), ["Tout relancer", "Clôturer"]);
    assert.match(screen({ value: PASSED }), /<button class="oq-button oq-button-primary" type="button"><span class="oq-button-label">Tout relancer/);
    const unrun: CampaignProgress = {
      ...PROGRESS,
      results: PROGRESS.results.map((result) => ({ path: result.path, title: result.title, verdict: "not_run" })),
    };
    assert.match(screen({ value: unrun }), /<button class="oq-button oq-button-primary" type="button"><span class="oq-button-label">Lancer les 2 non joués/);
    const closed = screen({ value: { ...PASSED, campaign: { ...RUNNING, status: "closed", closedAt: "2026-11-21T10:00:00.000Z" } } });
    assert.deepEqual(buttons(closed), []);
    assert.match(textOf(closed), /Clôturée Réussi local Avancement 2 \/ 2 joués 2 réussis Tests de la campagne/);
  });

  it("tells what was said of a planned campaign, composes it, and fixes its tests only once the choice is kept", () => {
    const composer = {
      tests: { value: [] },
      filter: EVERY_TEST,
      chosen: new Set<string>(),
      saving: false,
      onFilter: () => undefined,
      onTick: () => undefined,
      onSave: () => undefined,
    };
    const chosen = {
      campaign: { ...PLANNED, tests: [QUOTE], objective: "Livrer", targetVersion: "4.2", endsOn: "2026-12-05", owner: "QA" },
      results: [{ ...QUOTE, verdict: "not_run" as const }],
    };
    const composed = (changed: boolean, tests: readonly RepositoryTest[] = []) =>
      render(
        createElement(CampaignScreen, {
          project: "lakeside-tests",
          id: "c2",
          state: { value: chosen },
          gestures: {},
          onGesture: () => undefined,
          composer: { ...composer, tests: { value: tests }, changed },
        }),
      );
    assert.match(
      textOf(composed(false)),
      /Environnement local Version visée 4\.2 Fenêtre jusqu’au 5 déc\.(?: 2026)? Responsable QA Objectif Livrer Aucun test dans le dépôt/,
    );
    assert.match(composed(false), /<dl class="oq-facts oq-facts-across">/);
    const test = { ...QUOTE, steps: [], tags: [], applications: [] };
    assert.match(composed(false, [test]), /<button class="oq-button oq-button-primary" type="button"><span class="oq-button-label">Figer les tests/);
    assert.match(composed(true, [test]), /disabled=""><span class="oq-button-label">Figer les tests/);
  });

  it("says whether a closed campaign passed: every test passed, at once or on a retry", () => {
    const closing = (progress: CampaignProgress) => screen({ value: { ...progress, campaign: { ...progress.campaign, status: "closed" } } });
    assert.match(closing(PROGRESS), /<span class="oq-status oq-tone-ok">Clôturée<\/span><span class="oq-status oq-tone-ko">Échoué<\/span>/);
    assert.match(closing(PASSED), /<span class="oq-status oq-tone-ok">Réussi<\/span>/);
    const flaky = { ...PASSED, results: [{ ...PASSED.results[0]!, verdict: "flaky" as const }, PASSED.results[1]!] };
    assert.match(textOf(closing(flaky)), /Clôturée Réussi .* 1 réussi 1 instable/);
    assert.match(screen({ value: PROGRESS }), /<span class="campaign-said"><span class="oq-status oq-tone-info">En cours<\/span><span>local<\/span><\/span>/);
  });

  it("asks to confirm a closing, which can be given up", () => {
    const html = screen({ value: PROGRESS }, { confirming: true });
    assert.match(textOf(html), /Clôturer pour de bon \? Une campagne clôturée ne se relance plus\. Annuler Clôturer la campagne$/);
    assert.deepEqual(buttons(html), ["Tout relancer", "Lancer le test non joué", "Relancer l’échec", "Annuler", "Clôturer la campagne"]);
    // A launch that starts meanwhile holds the closing back, and leaves it to be given up.
    const launching = screen(
      { value: PROGRESS },
      { confirming: true },
      { startedAt: "2026-11-20T10:00:00.000Z", environment: "local", paths: [QUOTE.path], campaign: "c1" },
    );
    assert.match(launching, /disabled=""><span class="oq-button-label">Clôturer la campagne/);
    assert.doesNotMatch(launching, /disabled=""><span class="oq-button-label">Annuler/);
  });

  it("follows the launch that runs: how far it went, the tests it finished with their verdict, those still to come", () => {
    const launch: TestLaunch = { startedAt: "2026-11-20T10:00:00.000Z", environment: "local", paths: [QUOTE.path, POLICY.path], campaign: "c1" };
    assert.match(textOf(screen({ value: PROGRESS }, {}, launch)), /Lancement en préparation : installation/);
    const running = screen({ value: PROGRESS }, {}, { ...launch, progress: { total: 2, finished: [{ ...POLICY, verdict: "passed" }] } });
    assert.match(textOf(running), /Lancement en cours : 1 \/ 2 tests finis Les tests de la campagne tournent/);
    assert.match(running, /role="progressbar" aria-label="Avancement du lancement" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"/);
    assert.doesNotMatch(textOf(running), /Bloquants/, "what keeps it from passing waits for the end of the launch");
    assert.match(textOf(running), /En cours Answer an insurance quote dans le lancement en cours Réussi Display the detail of a policy à l’instant/);
    assert.doesNotMatch(running, /href="#\/executions\/result/, "a test of the launch leads to no result until it ended");
    assert.match(running, /disabled=""><span class="oq-button-label">Tout relancer/);
    assert.match(running, /disabled=""><span class="oq-button-label">Clôturer<\/span>/, "a campaign is not closed while a launch of it runs");
    assert.doesNotMatch(screen({ value: PROGRESS }), /disabled=""><span class="oq-button-label">Clôturer/);
    const other = screen({ value: PROGRESS }, {}, { ...launch, paths: [QUOTE.path] });
    assert.match(textOf(other), /Non joué Display the detail of a policy/);
  });

  it("says the gesture asked of the instance, and why it refused one", () => {
    for (const gesture of ["launch", "launch_failed", "launch_not_run"] as CampaignGesture[])
      assert.match(textOf(screen({ value: PROGRESS }, { pending: gesture })), /Envoi…/);
    assert.match(textOf(screen({ value: PROGRESS }, { confirming: true, pending: "confirm_close" })), /Envoi…/);
    assert.match(textOf(screen({ value: PROGRESS }, { refusal: "Refusé." })), /Refusé\./);
  });

  it("launches the tests a gesture names", () => {
    assert.deepEqual((["launch_failed", "launch_not_run", "launch"] as CampaignGesture[]).map(launchScopeOf), ["failed", "not_run", undefined]);
  });

  it("asks for the gesture a button names", () => {
    const asked: CampaignGesture[] = [];
    const onGesture = (gesture: CampaignGesture): number => asked.push(gesture);
    for (const gestures of [{}, { confirming: true }]) {
      const node = createElement(CampaignScreen, { project: "lakeside-tests", id: "c1", state: { value: PROGRESS }, gestures, onGesture });
      for (const button of elementsOf(node, "button")) (button["onClick"] as () => void)();
    }
    assert.deepEqual(asked, [
      "launch",
      "launch_not_run",
      "launch_failed",
      "close",
      "launch",
      "launch_not_run",
      "launch_failed",
      "cancel_close",
      "confirm_close",
    ]);
  });

  it("says it reads the campaign until the instance answered, and why it could not", () => {
    assert.match(textOf(screen({})), /^Campagnes lakeside-tests \/ Campagnes \/ c1 c1 Lecture de la campagne Elle apparaît dès que l’instance a répondu\.$/);
    assert.match(textOf(screen({ unread: "Down." })), /Lecture de la campagne Down\.$/);
  });
});
