import assert from "node:assert/strict";
import { createElement, type ReactNode } from "react";
import type { Session } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { AgentHomeScreen, type AgentHomeScreenProps } from "../../src/agent/agent-home-screen.tsx";
import { linksOf, render, textOf } from "../render.ts";
import { COMPLETED, QUEUED, RUNNING, SESSION_ID } from "./session-fixture.ts";

/** An earlier session that stopped without ending: nothing tells what it was asked. */
const INTERRUPTED: Session = {
  id: "oqas-2026-11-14T09-12-00-000Z",
  openedAt: "2026-11-14T09:12:00.000Z",
  lastEventAt: "2026-11-14T09:13:00.000Z",
  state: "interrupted",
};

/** A session whose agents work on a request the API has not told yet. */
const UNASKED: Session = {
  id: "oqas-2026-11-16T08-00-00-000Z",
  openedAt: "2026-11-16T08:00:00.000Z",
  lastEventAt: "2026-11-16T08:00:01.000Z",
  state: "running",
};

/**
 * The entry of the agent, as an element.
 *
 * @param props - What differs from an entry whose sessions are not listed and where nothing was asked.
 * @returns The element.
 */
function entry(props: Partial<AgentHomeScreenProps> = {}): ReactNode {
  return createElement(AgentHomeScreen, { project: "lakeside-tests", opening: { state: "idle" }, ...props });
}

/**
 * Renders the entry of the agent.
 *
 * @param sessions - The sessions the API listed; none before it answered.
 * @param props - What else differs from an entry where nothing was asked.
 * @returns Its HTML.
 */
function home(sessions?: readonly Session[], props: Partial<AgentHomeScreenProps> = {}): string {
  return render(entry({ ...props, ...(sessions === undefined ? {} : { sessions }) }));
}

/** The way to the history of the sessions, in the header of the entry. */
const HISTORY = "#/agent?sessions=all";

describe("the entry of the agent", () => {
  it("is headed by the agent and the way to the history of its sessions, and asks what to test", () => {
    const html = home();
    assert.match(html, /<h1 tabindex="-1">Agent<\/h1><div class="actions"><a class="btn" href="#\/agent\?sessions=all">Historique des sessions<\/a><\/div>/);
    assert.match(
      textOf(html),
      /^Agent Historique des sessions Que doivent tester les agents \? Ils conçoivent, écrivent et exécutent les tests sur une branche dédiée\. Vous gardez la main tout du long\. Dites aux agents quoi tester Me poser les questions Quand un agent hésite, il vous demande d’abord, dix minutes au plus ; sans réponse, l’Arbitre tranche à votre place\. ⌘ ↵ Démarrer une session Sessions /,
    );
    assert.match(
      html,
      /<h2 class="agent-home-title">Que doivent tester les agents \?<\/h2><p class="agent-home-lead">.*?<\/p><\/div><form class="agent-home-prompt">/,
    );
  });

  it("offers a form that opens a session: a labelled request, required, and a button to send it, idle while the request is empty", () => {
    const html = home();
    assert.match(html, /<label class="sr-only" for="agent-home-request">Dites aux agents quoi tester<\/label>/);
    assert.match(html, /<textarea id="agent-home-request" name="request" required="" placeholder="[^"]+"><\/textarea>/);
    assert.match(
      html,
      /<button type="submit" class="btn primary agent-home-send" disabled="" aria-keyshortcuts="Control\+Enter Meta\+Enter"><svg [^>]*>.*?<\/svg><span class="agent-home-send-label">Démarrer une session<\/span><\/button>/,
    );
    assert.doesNotMatch(html, /role="alert"|Ouverture…/);
  });

  it("lets the request the address writes be sent at once, but not one of blanks", () => {
    assert.match(
      home([], { request: "tester la recherche" }),
      /<button type="submit" class="btn primary agent-home-send" aria-keyshortcuts="[^"]+"><svg [^>]*>.*?<\/svg><span class="agent-home-send-label">Démarrer une session<\/span><\/button>/,
    );
    assert.match(home([], { request: "   " }), /<button type="submit" class="btn primary agent-home-send" disabled=""/);
  });

  it("asks under the request what of the project to keep the session to, once the configuration was read", () => {
    assert.doesNotMatch(home([]), /scope-picker/);
    const choices = {
      environments: ["local"],
      applications: [{ id: "shop", name: "Shop" }],
      domains: [{ id: "quotes", label: "Devis", description: "Les demandes de devis.", sources: [] }],
      levels: ["functional" as const],
    };
    const html = home([], { choices });
    assert.match(
      textOf(html),
      /Périmètre Tout le projet · local Modifier Environnement local Applications toutes toutes Shop Domaines tous tous Devis — Les demandes de devis\. Niveaux tous tous Fonctionnel/,
    );
    assert.match(html, /<input type="hidden" name="environment" value="local"\/>/);
  });

  it("locks the form and says it opens the session while the request is sent", () => {
    const html = home([], { opening: { state: "sending" } });
    assert.match(html, /<textarea id="agent-home-request" name="request" required="" disabled="" /);
    assert.match(
      html,
      /<button type="submit" class="btn primary agent-home-send" disabled="" aria-keyshortcuts="[^"]+"><svg [^>]*>.*?<\/svg><span class="agent-home-send-label">Ouverture…<\/span><\/button>/,
    );
    assert.doesNotMatch(html, /Démarrer une session|role="alert"/);
  });

  it("says why the instance refused to open a session, and lets the person ask again", () => {
    const html = home([], { request: "tester la recherche", opening: { state: "refused", message: "Une session est déjà en cours." } });
    assert.match(html, /<\/button><\/span><\/div><span class="small agent-home-refused" role="alert">Une session est déjà en cours\.<\/span><\/form>/);
    assert.doesNotMatch(html, /disabled/);
  });

  it("says why the API could not list the sessions, in place of saying it reads them, until they are listed", () => {
    const html = home(undefined, { unlisted: "The folder of the sessions cannot be read." });
    assert.match(html, /<div class="card row small muted" role="status">The folder of the sessions cannot be read\.<\/div><\/section>/);
    assert.doesNotMatch(html, /Lecture des sessions/);
    assert.doesNotMatch(home([COMPLETED], { unlisted: "The folder of the sessions cannot be read." }), /cannot be read|role="status"/);
  });

  it("says it reads the sessions before they are listed, as a status a screen reader announces", () => {
    const html = home();
    assert.match(textOf(html), /Sessions Lecture des sessions…$/);
    assert.match(html, /<div class="card row small muted" role="status">Lecture des sessions…<\/div>/);
    assert.deepEqual(linksOf(html), [HISTORY]);
    assert.doesNotMatch(html, /class="state"/);
  });

  it("says a project has no session yet, and when the first will show", () => {
    const html = home([]);
    assert.match(textOf(html), /Sessions Aucune session pour l’instant La première apparaîtra ici dès qu’une demande sera faite\.$/);
    assert.doesNotMatch(html, /Lecture des sessions/);
  });

  it("starts from what the project holds: the tests that failed, those to review, the domains to cover, each that holds nothing left out", () => {
    const html = home([], { existing: { failing: 12, toReview: 1, domains: 11 } });
    assert.match(
      textOf(html),
      /Démarrer une session Suggestions d’après l’état de la recette Corriger les 12 tests échoués Leur dernier passage a échoué\. Relire le nouveau test Écrit par les agents, en attente de votre décision\. Couvrir un domaine 11 domaines cartographiés dans Découverte\. Sessions/,
    );
    assert.deepEqual(linksOf(html), [HISTORY, "#/tests?outcome=failed", "#/review", "#/discovery"]);
    assert.match(html, /<a class="agent-home-way" href="#\/tests\?outcome=failed"><span class="agent-home-way-icon"><svg/);
    assert.deepEqual(linksOf(home([], { existing: { failing: 0, toReview: 2, domains: 0 } })), [HISTORY, "#/review"]);
    assert.doesNotMatch(home([], { existing: { failing: 0, toReview: 0, domains: 0 } }), /Suggestions/);
  });

  it("lists a session per row: the agent that answered, what was asked, its facts, then how it went", () => {
    const text = textOf(home([RUNNING, COMPLETED, INTERRUPTED]));
    assert.match(text, /Sessions · 1 en direct tester la recherche d'un client 15 nov.(?: 2026)? à 14:44 En direct /);
    assert.match(text, /tester la recherche d'un client 15 nov.(?: 2026)? à 14:44 · local · 1 min 54 s · 1 test conçu Réussi /);
    assert.match(text, /Session sans demande 14 nov.(?: 2026)? à 09:12 Interrompue$/);
    assert.doesNotMatch(text, /Lecture des sessions|Aucune session/);
  });

  it("draws each session as a row of the list, led by the agent that answered and ended by how it went", () => {
    const html = home([RUNNING]);
    assert.match(
      html,
      new RegExp(
        `<a class="oq-row oq-row-flush oq-row-link" href="#/agent/sessions/${SESSION_ID}"><span class="oq-row-leading"><span class="oq-monogram oq-monogram-md oq-monogram-role-intake" aria-hidden="true">`,
      ),
    );
    assert.match(html, /<span class="oq-row-trailing"><span class="oq-status oq-tone-info">En direct<\/span><\/span><\/a>/);
    assert.doesNotMatch(html, /oq-row-chevron/);
  });

  it("says a queued session waits for an agent, where its facts go, without marking it as live", () => {
    const html = home([QUEUED, COMPLETED]);
    assert.match(textOf(html), /Sessions tester la recherche d'un client 15 nov.(?: 2026)? à 14:44 · en attente d’un agent En file/);
    assert.doesNotMatch(html, /oq-monogram-light-busy|en direct/);
    assert.match(html, /<span class="oq-status oq-tone-outline">En file<\/span>/);
    assert.match(textOf(home([{ ...UNASKED, state: "queued" }])), /Session sans demande 16 nov.(?: 2026)? à 08:00 · en attente d’un agent En file$/);
  });

  it("names a session nothing was asked of by whether its agents still work, or as the mapping it is", () => {
    const text = textOf(home([UNASKED, { ...UNASKED, state: "completed" }]));
    assert.match(text, /Session en cours 16 nov.(?: 2026)? à 08:00 En direct Session sans demande 16 nov.(?: 2026)? à 08:00 Terminée$/);
    assert.match(textOf(home([{ ...UNASKED, purpose: "map" }])), /^.*Cartographie des connaissances 16 nov.(?: 2026)? à 08:00 En direct$/);
    assert.match(home([{ ...UNASKED, purpose: "map" }]), /oq-monogram-role-intake" aria-hidden="true"><span class="oq-monogram-face" data-initials="C"/);
  });

  it("tells the facts of a result even when it holds no test, and how each session stands", () => {
    const stopped: Session = { ...COMPLETED, result: { outcome: "stopped", durationMs: 42_000, modelRequests: 3, tests: [] } };
    const html = home([stopped, { ...RUNNING, state: "interrupted" }]);
    assert.match(textOf(html), /15 nov.(?: 2026)? à 14:44 · local · 42 s Arrêté/);
    assert.match(html, /<span class="oq-status oq-tone-neutral">Arrêté<\/span>/);
    assert.match(html, /<span class="oq-status oq-tone-warn">Interrompue<\/span>/);
  });

  it("leads from each session to its thread", () => {
    assert.deepEqual(linksOf(home([COMPLETED, INTERRUPTED])), [HISTORY, `#/agent/sessions/${SESSION_ID}`, `#/agent/sessions/${INTERRUPTED.id}`]);
  });

  it("offers beside a session that runs, and it alone, to stop it, by the confirmation on its screen", () => {
    const html = home([UNASKED, QUEUED, COMPLETED]);
    assert.deepEqual(linksOf(html), [
      HISTORY,
      `#/agent/sessions/${UNASKED.id}`,
      `#/agent/sessions/${UNASKED.id}?stop=ask`,
      `#/agent/sessions/${QUEUED.id}`,
      `#/agent/sessions/${SESSION_ID}`,
    ]);
    assert.match(
      html,
      /<a class="oq-icon-button" href="[^"]+\?stop=ask" aria-label="Arrêter la session « Session en cours »" title="Arrêter la session « Session en cours »"><svg/,
    );
    assert.equal(html.match(/agent-home-session-live/g)?.length, 1);
  });

  it("shows the latest sessions and leads to all of them, or shows them all when asked", () => {
    const many = Array.from({ length: 7 }, (_, rank) => ({ ...INTERRUPTED, id: `oqas-${rank}` }));
    const recent = home(many);
    assert.equal(recent.match(/class="oq-row /g)?.length, 5);
    assert.match(recent, /<a class="agent-home-all" href="#\/agent\?sessions=all">Tout voir<\/a>/);
    const all = home(many, { all: true });
    assert.equal(all.match(/class="oq-row /g)?.length, 7);
    assert.doesNotMatch(all, /agent-home-all/);
  });

  it("marks the session whose agents work by the light of its agent, and counts the live ones in the header of the list", () => {
    const html = home([RUNNING, UNASKED, INTERRUPTED, { ...COMPLETED, id: "oqas-2026-11-13T10-00-00-000Z" }]);
    assert.equal(html.match(/oq-monogram-light-busy/g)?.length, 2);
    assert.match(html, /<span class="oq-status oq-tone-info">En direct<\/span>/);
    assert.match(textOf(html), /Sessions · 2 en direct /);
    assert.match(textOf(home([COMPLETED])), /Sessions tester la recherche/);
  });

  it("tells a session that failed tests by how many failed", () => {
    const failed: Session = {
      ...COMPLETED,
      result: { ...COMPLETED.result!, outcome: "failed", tests: [{ ...COMPLETED.result!.tests[0]!, verdict: "failed" }] },
    };
    assert.match(home([failed]), /oq-outcome-icon-failed" aria-hidden="true">.*?<\/span>1 échoué<\/span>/);
  });
});
