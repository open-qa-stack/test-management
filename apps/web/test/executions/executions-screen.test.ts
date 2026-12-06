import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ExecutionList, RepositoryTest, Session, TestLaunch } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { ExecutionsScreen, type ExecutionsControls, type ExecutionsScreenProps } from "../../src/executions/executions-screen.tsx";
import { linksOf, render, textOf } from "../render.ts";
import { DETAIL, EXECUTIONS } from "./executions-fixture.ts";

/** The session that ran the first execution. */
const SESSION = { id: "8d3f1a52-0c4e-4b8a-9e61-7f2a5c9d0b13", request: "Test the policies", openedAt: "", lastEventAt: "", state: "completed" } as Session;

/** What the person does on the screen, which drawing it never calls. */
const CONTROLS: ExecutionsControls = {
  origin: () => undefined,
  campaign: () => undefined,
  period: () => undefined,
  size: () => undefined,
};

/** The test of the repository that failed, which tells its application. */
const EDIT = { path: DETAIL, title: "Policies › Edit a policy", steps: [], tags: [], applications: ["policy-management"] } as RepositoryTest;

/** The moment the screen is drawn at: the day after the second execution. */
const NOW = new Date("2026-11-19T12:00:00.000Z");

/** A page of the executions, the first of those the query keeps unless the page says otherwise. */
const pageOf = (items: ExecutionList["items"], more: Partial<ExecutionList> = {}): ExecutionList => ({ items, total: items.length, start: 0, ...more });

/** The screen in a state, narrowed as the address says, as HTML. */
const screen = (state: PolledState<ExecutionList> = { value: pageOf(EXECUTIONS) }, more: Partial<ExecutionsScreenProps> = {}): string =>
  render(createElement(ExecutionsScreen, { project: "lakeside-tests", sessions: [SESSION], state, filter: {}, controls: CONTROLS, now: NOW, ...more }));

describe("the executions of the tests", () => {
  it("leads to the launch of the tests, and says it reads the executions until the instance listed them, and why it could not", () => {
    assert.equal(textOf(screen({})), "Exécutions Lancer une exécution Lecture des exécutions Elles apparaissent dès que l’instance a répondu.");
    assert.match(textOf(screen({ unread: "L’instance ne répond pas." })), /Lecture des exécutions L’instance ne répond pas\.$/);
    assert.equal(linksOf(screen({}))[0], "#/executions/running");
  });

  it("says the instance keeps no execution yet, and none of a filter once narrowed to it", () => {
    assert.match(
      textOf(screen({ value: pageOf([]) })),
      /Aucune exécution pour l’instant Les exécutions des tests apparaissent ici dès qu’une session de l’agent a lancé/,
    );
    for (const more of [
      { filter: { outcome: "failing" } },
      { filter: { origin: "manual" } },
      { filter: { campaign: "c1" } },
      { filter: { period: "day" } },
      { before: "e1" },
    ] as const)
      assert.match(
        textOf(screen({ value: pageOf([]) }, more)),
        /30 derniers jours Aucune exécution ne correspond Aucune exécution gardée ne correspond à ces filtres\.$/,
      );
  });

  it("shows each execution as a card under the day it ran: whether a test failed, its date, the session that ran it, where, how many tests and how long, never a commit", () => {
    const html = screen(undefined, { tests: [EDIT] });
    const text = textOf(html);
    assert.match(
      text,
      /^Exécutions Lancer une exécution Les exécutions des tests, la plus récente d’abord\. Toutes Avec un échec Sans échec Toutes les origines Session de l’agent Lancement manuel Campagne Planification Toutes les dates Dernières 24 heures 7 derniers jours 30 derniers jours Aujourd’hui 1 échec 19 nov\.(?: 2026)? à \d\d:\d\d Session de l’agent · « Test the policies » 5 tests · 9 s 2 \/ 5 réussis /,
    );
    assert.match(html, /<span class="oq-status oq-status-outcome oq-tone-ko"><span class="oq-outcome-icon oq-outcome-icon-failed" aria-hidden="true">/);
    assert.match(html, new RegExp(`<a href="#/agent/sessions/${SESSION.id}">« Test the policies »</a>`));
    assert.doesNotMatch(text, /4f2a9c0/);
    assert.match(
      text,
      / Hier Sans échec 18 nov\.(?: 2026)? à \d\d:\d\d Session de l’agent 0 test · 0 s Détail du test 1–2 sur 2 25 par page 50 par page 100 par page$/,
    );
    // An older day is named by its date.
    assert.match(textOf(screen(undefined, { now: new Date("2026-11-25T12:00:00.000Z") })), / 30 derniers jours 19 nov\. 1 échec .* 18 nov\. Sans échec /);
  });

  it("lists each test that failed, with where and why, and its application once the tests of the repository are read", () => {
    const html = screen(undefined, { tests: [EDIT] });
    assert.match(
      textOf(html),
      / 2 \/ 5 réussis Policies › Edit a policy Étape 3 · Save the policy · Attendu "Saved", obtenu "Refused" policy-management Voir l’échec Détail des 5 tests /,
    );
    assert.match(html, /<span class="oq-category-label oq-category-label-\d">policy-management<\/span>/);
    assert.doesNotMatch(screen(), /oq-category-label/);
  });

  it("says why a test failed by its error alone when the assertion does not tell, and nothing when the failure tells neither", () => {
    const [latest] = EXECUTIONS;
    const failedWith = (failure: object | undefined): string => {
      const result = { path: DETAIL, title: "Policies › Edit a policy", project: "policy-management", verdict: "failed" as const, durationMs: 5300 };
      return textOf(screen({ value: pageOf([{ ...latest!, results: [failure === undefined ? result : { ...result, failure }] }]) }));
    };
    assert.match(failedWith({ message: "Error: timed out" }), / Policies › Edit a policy Error: timed out Voir l’échec /);
    assert.match(failedWith({}), / Policies › Edit a policy Voir l’échec /);
    assert.match(failedWith(undefined), / Policies › Edit a policy Voir l’échec /);
  });

  it("says the environment an execution ran against, when it is kept", () => {
    assert.match(
      textOf(screen({ value: pageOf([{ ...EXECUTIONS[0]!, environment: "staging" }]) })),
      / « Test the policies » Environnement staging · 5 tests · 9 s /,
    );
  });

  it("says an execution of a campaign is one, leading to the campaign, whatever session the console lists", () => {
    const [latest] = EXECUTIONS;
    const launched = { ...latest!, origin: "campaign" as const, campaignId: "c1" };
    assert.match(textOf(screen({ value: pageOf([launched]) })), / Campagne · 5 tests d’une campagne /);
    const campaign = {
      id: "c1",
      name: "Recette 4.2",
      environment: "local",
      targetVersion: "4.2",
      status: "in_progress" as const,
      createdAt: "2026-11-20T08:00:00.000Z",
      tests: [],
      counts: { passed: 0, failed: 0, flaky: 0, skipped: 0, not_run: 0 },
    };
    const named = screen({ value: pageOf([launched]) }, { campaigns: [campaign] });
    assert.match(textOf(named), / Planification Toutes les campagnes Recette 4\.2 Toutes les dates /);
    assert.match(
      named,
      /<span class="exec-card-origin">Campagne · <a href="#\/campaigns\/view\?id=c1">Campagne « Recette 4\.2 » · 5 tests<\/a><\/span><span class="exec-card-meta">Environnement 4\.2 · 5 tests · 9\ss<\/span>/,
    );
    // An execution run by hand names no session.
    const { sessionId: _session, ...byHand } = latest!;
    assert.match(textOf(screen({ value: pageOf([{ ...byHand, origin: "manual" as const }]) })), / Lancement manuel 5 tests · 9\ss /);
  });

  it("says at a glance what came of the tests of an execution: how many passed of all, and a bar of what came of them", () => {
    const html = screen();
    assert.match(html, /<span class="oq-score"><span class="oq-score-value">2<\/span><span class="oq-score-note">\/ 5 réussis<\/span><\/span>/);
    assert.match(
      html,
      /<span class="oq-outcome-bar oq-outcome-bar-md" role="img" aria-label="2 réussis, 1 instable, 1 ignoré, 1 échoué"><span class="oq-outcome-bar-ok" style="flex-grow:2"><\/span><span class="oq-outcome-bar-ko" style="flex-grow:1"><\/span><span class="oq-outcome-bar-none" style="flex-grow:2"><\/span><\/span>/,
    );
    const [latest] = EXECUTIONS;
    const passed = { ...latest!, results: latest!.results.filter((result) => result.verdict === "passed") };
    const sound = screen({ value: pageOf([passed]) });
    assert.match(textOf(sound), / Sans échec 19 nov\. /);
    assert.doesNotMatch(sound, /Voir l|exec-card-failures/);
  });

  it("leads to the session, to each test that failed, to the failures of an execution, then to each of its tests", () => {
    const [first, second] = EXECUTIONS;
    assert.deepEqual(linksOf(screen()).slice(4), [
      `#/executions/view?id=${first!.id}`,
      `#/agent/sessions/${SESSION.id}`,
      `#/executions/result?id=${first!.id}&path=${encodeURIComponent(DETAIL)}`,
      `#/executions/view?id=${first!.id}`,
      `#/executions/view?id=${first!.id}&view=all`,
      `#/executions/view?id=${second!.id}`,
      `#/executions/view?id=${second!.id}&view=all`,
    ]);
  });

  it("shows the launch that runs above the executions kept, on the first page, unless narrowed to what it is not", () => {
    const running: TestLaunch = { startedAt: "2026-11-19T11:00:00.000Z", environment: "staging", paths: [DETAIL] };
    const told = / En cours 19 nov\.(?: 2026)? à \d\d:\d\d Lancement manuel · staging Préparation des tests…/;
    assert.match(textOf(screen(undefined, { running })), told);
    assert.match(textOf(screen(undefined, { running, filter: { origin: "manual", period: "day" } })), told);
    assert.equal(linksOf(screen(undefined, { running }))[4], "#/executions/running");
    for (const more of [{ filter: { outcome: "failing" } }, { filter: { origin: "design" } }, { filter: { campaign: "c1" } }, { before: "e1" }] as const)
      assert.doesNotMatch(textOf(screen(undefined, { running, ...more })), /En cours/);
    // It is there too when the instance keeps none yet, and tells how far it went.
    const some = { ...running, campaign: "c1", progress: { total: 5, finished: [{ path: DETAIL, title: "A", verdict: "passed" as const }] } };
    const alone = textOf(screen({ value: pageOf([]) }, { running: some, filter: {} }));
    assert.match(alone, / Campagne · staging 1 \/ 5 tests$/);
  });

  it("marks the outcome chosen, selects the other filters chosen, tells which executions the page shows, and leads to the older ones and back to the latest ones, keeping the filter", () => {
    const html = screen({ value: pageOf(EXECUTIONS, { total: 132, start: 25, next: "e9" }) }, { filter: { outcome: "failing", period: "week" }, before: "e0" });
    assert.deepEqual(linksOf(html).slice(1, 4), [
      "#/executions?period=week",
      "#/executions?outcome=failing&period=week",
      "#/executions?outcome=passing&period=week",
    ]);
    assert.match(html, /<a class="oq-filter" href="#\/executions\?outcome=failing&amp;period=week" aria-current="true">Avec un échec<\/a>/);
    assert.match(
      html,
      /<select aria-label="Période"><option value="">Toutes les dates<\/option><option value="day">Dernières 24 heures<\/option><option value="week" selected="">/,
    );
    assert.deepEqual(linksOf(html).slice(-2), ["#/executions?outcome=failing&period=week", "#/executions?outcome=failing&period=week&before=e9"]);
    assert.match(textOf(html), /26–27 sur 132 ← Les plus récentes Plus anciennes → 25 par page 50 par page 100 par page$/);
    // The first page leads to no latest ones, and the last one to no older ones.
    assert.doesNotMatch(textOf(screen()), /Les plus récentes|Plus anciennes/);
  });
});
