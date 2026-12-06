import assert from "node:assert/strict";
import { createElement } from "react";
import type { Project, Session } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { MoreScreen } from "../src/shell/more-screen.tsx";
import { AgentsMark, busyOf } from "../src/shell/agents-mark.tsx";
import { Shell, type ShellMenu } from "../src/shell/shell.tsx";
import { at, linksOf, render, textOf } from "./render.ts";
import { speaking } from "./i18n/in-language.ts";

const inEnglish = speaking("en");

/**
 * A project as the API describes it.
 *
 * @param applications - How many applications it has.
 * @returns The project.
 */
function projectWith(applications: number): Project {
  return {
    name: "lakeside-tests",
    applications: Array.from({ length: applications }, (_, rank) => ({ id: `application-${rank}`, name: `Application ${rank}` })),
  };
}

/**
 * Renders the shell around a page.
 *
 * @param hash - The address the console is at.
 * @param props - The project, and whether the instance no longer answers.
 * @returns Its HTML.
 */
function shell(hash: string, props: { readonly project?: Project; readonly unreachable?: boolean; readonly menu?: ShellMenu } = {}): string {
  return render(createElement(Shell, { route: at(hash), ...props }, createElement("p", null, "page")));
}

/**
 * Lists the entries of the menu, then the tabs, the shell marks as the place the console is in.
 *
 * @param hash - The address the console is at.
 * @returns Where each marked entry leads.
 */
function marked(hash: string): string[] {
  return [...shell(hash).matchAll(/<a href="([^"]+)" class="on" aria-current="page">/g)].map((match) => match[1]!);
}

describe("the shell", () => {
  it("frames the page between the bar of a phone and the menu, the tabs of a phone after it", () => {
    const html = shell("#/");
    assert.match(textOf(html), /^Open QA Stack Open QA Stack Agents disponibles Rechercher… ⌘K Recette Agent /);
    assert.match(
      html,
      /^<div class="shell"><header class="top"><a class="brand" href="#\/agent"><span class="oq-mark oq-mark-md oq-mark-idle" role="img" aria-label="Agents disponibles"><span class="oq-mark-face"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.5 3.5 7.5-8.5"><\/path><\/svg><\/span><span class="oq-mark-light"><\/span><\/span><span>Open QA Stack<\/span><\/a><span class="top-project"><\/span><\/header><aside id="shell-sidebar" class="shell-sidebar"><div class="side-head"><a class="side-project" href="#\/agent"><span class="oq-mark oq-mark-md oq-mark-idle" aria-hidden="true"><span class="oq-mark-face"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.5 3.5 7.5-8.5"><\/path><\/svg><\/span><span class="oq-mark-light"><\/span><\/span><span class="side-project-text"><b>Open QA Stack<\/b><small>Agents disponibles<\/small><\/span><\/a><\/div><a class="side-search" href="#\/\?find=open"/,
    );
    assert.match(html, /<\/aside><main class="shell-page"><p>page<\/p><\/main><nav class="tabs" aria-label="Onglets">.*<\/nav><\/div>$/);
  });

  it("lists the agent, the discovery, the review, the tests, the blocks, the executions, the campaigns, the defects, the applications, the knowledge, the memory and the configuration as links, then the help of the shortcuts, and the tabs of a phone", () => {
    const html = shell("#/");
    assert.match(
      textOf(html),
      /Recette Agent Navigateur Découverte À relire Tests Blocs Exécutions Campagnes Anomalies Instance Applications Connaissances Mémoire Configuration Raccourcis clavier \? page Agent À relire Tests Exécutions Plus$/,
    );
    assert.deepEqual(linksOf(html), [
      "#/agent",
      "#/agent",
      "#/?find=open",
      "#/agent",
      "#/browser",
      "#/discovery",
      "#/review",
      "#/tests",
      "#/blocks",
      "#/executions",
      "#/campaigns",
      "#/defects",
      "#/applications",
      "#/knowledge",
      "#/memory",
      "#/configuration",
      "#/?keys=open",
      "#/agent",
      "#/review",
      "#/tests",
      "#/executions",
      "#/more",
    ]);
  });

  it("keeps the tabs of a phone to the screens of the navigation: a screen under one of them leads back to it instead", () => {
    assert.match(shell("#/tests"), /<nav class="tabs"/);
    assert.match(shell("#/more"), /<nav class="tabs"/);
    for (const hash of ["#/tests/view?path=a.spec.ts", "#/agent/sessions/s1", "#/knowledge/manuals"]) assert.doesNotMatch(shell(hash), /class="tabs"/, hash);
  });

  it("marks the entry and the tab the console is under, the tab of the other entries under any of them, and nothing elsewhere", () => {
    assert.deepEqual(marked("#/"), ["#/agent", "#/agent"]);
    assert.deepEqual(marked("#/agent"), ["#/agent", "#/agent"]);
    assert.deepEqual(marked("#/agent/sessions/oqas-2026-11-15T14-44-06-348Z"), ["#/agent"]);
    assert.deepEqual(marked("#/review"), ["#/review", "#/review"]);
    assert.deepEqual(marked("#/tests"), ["#/tests", "#/tests"]);
    assert.deepEqual(marked("#/executions"), ["#/executions", "#/executions"]);
    assert.deepEqual(marked("#/configuration"), ["#/configuration", "#/more"]);
    assert.deepEqual(marked("#/knowledge/manuals"), ["#/knowledge"]);
    assert.deepEqual(marked("#/campaigns/view?id=c1"), ["#/campaigns"]);
    assert.deepEqual(marked("#/memory"), ["#/memory", "#/more"]);
    assert.deepEqual(marked("#/more"), ["#/more"]);
    assert.deepEqual(marked("#/nowhere"), []);
  });

  it("opens the help of the shortcuts in a panel over the screen, keeping where the screen is, each named in the language of the console", async () => {
    const closed = shell("#/review?id=a");
    assert.match(
      closed,
      /<div class="side-foot"><a class="side-help" href="#\/review\?id=a&amp;keys=open" aria-haspopup="dialog" aria-keyshortcuts="\?" title="Raccourcis clavier"><svg [^>]*>.*?<\/svg><span class="nav-label">Raccourcis clavier<\/span><kbd class="oq-kbd">\?<\/kbd><\/a><\/div>/,
    );
    assert.doesNotMatch(closed, /<dialog/);
    const open = shell("#/review?id=a&keys=open");
    assert.match(open, /<dialog class="side-panel" aria-labelledby="shell-shortcuts">/);
    assert.match(open, /<a class="side-panel-close" href="#\/review\?id=a"/);
    assert.match(
      textOf(open.slice(open.indexOf("<dialog"))),
      /^Raccourcis clavier Partout Ctrl K Rechercher un écran, ou demander aux agents \? Ouvrir cette aide Échap Fermer le panneau ouvert Agent Ctrl Entrée Envoyer la demande \(⌘ \+ Entrée sur Mac\) Entrée Envoyer un message à une session Maj Entrée Aller à la ligne dans un message À relire J Test suivant K Test précédent V Valider le test affiché C Demander une correction du test affiché E Écarter le test affiché Fiche d’un test R Relancer le test Résultat d’une exécution ← Étape précédente → Étape suivante$/,
    );
    await inEnglish();
    assert.match(
      textOf(shell("#/?keys=open")),
      /Keyboard shortcuts Everywhere Ctrl K Search a screen, or ask the agents \? Open this help Esc Close the open panel Agent Ctrl Enter Send the request/,
    );
  });

  it("has a button beside the mark of the menu that folds it to its icons and unfolds it, when it is given one, and none otherwise", () => {
    const toggle = (): void => undefined;
    const unfolded = shell("#/", { menu: { folded: false, toggle } });
    assert.match(
      unfolded,
      /<div class="side-head"><a class="side-project" href="#\/agent"><span class="oq-mark oq-mark-md oq-mark-idle" aria-hidden="true"><span class="oq-mark-face"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.5 3.5 7.5-8.5"><\/path><\/svg><\/span><span class="oq-mark-light"><\/span><\/span><span class="side-project-text"><b>Open QA Stack<\/b><small>Agents disponibles<\/small><\/span><\/a><button type="button" class="menu-toggle" aria-controls="shell-sidebar" aria-expanded="true" aria-label="Replier le menu" title="Replier le menu">/,
    );
    const folded = shell("#/", { menu: { folded: true, toggle } });
    assert.match(folded, /^<div class="shell folded">/);
    assert.match(folded, /<button [^>]*aria-expanded="false" aria-label="Déplier le menu"/);
    assert.doesNotMatch(shell("#/"), /menu-toggle/);
  });

  it("says the instance no longer answers only when it cannot be reached", () => {
    assert.doesNotMatch(shell("#/"), /Hors ligne|role="alert"/);
    assert.doesNotMatch(shell("#/", { unreachable: false }), /Hors ligne/);
    const html = shell("#/", { unreachable: true });
    assert.match(html, /^<div class="shell"><div class="env" role="alert">/);
    assert.match(textOf(html), /^● Hors ligne — l’instance ne répond plus ; la page reprendra seule dès son retour Open QA Stack/);
  });

  it("names the project in the bar of a phone and over the menu, under the mark of its agents, once the API described it", () => {
    const html = shell("#/", { project: projectWith(2) });
    assert.match(textOf(html), /^Open QA Stack lakeside-tests lakeside-tests Agents disponibles Rechercher… ⌘K Recette Agent/);
    assert.match(html, /<span class="top-project">lakeside-tests<\/span>/);
    assert.match(html, /<span class="side-project-text"><b>lakeside-tests<\/b><small>Agents disponibles<\/small><\/span>/);
  });

  it("names the console over the menu while the project has no name yet", () => {
    const html = shell("#/", { project: { applications: projectWith(2).applications } });
    assert.doesNotMatch(html, /undefined/);
    assert.match(textOf(html), /^Open QA Stack Open QA Stack Agents disponibles Rechercher… ⌘K Recette Agent /);
  });

  it("is written in English when the console speaks it", async () => {
    await inEnglish();
    const text = textOf(shell("#/", { project: projectWith(1), unreachable: true }));
    assert.match(text, /● Offline — the instance no longer answers; the page picks up by itself once it is back Open QA Stack lakeside-tests/);
    assert.match(
      text,
      /lakeside-tests Agents available Search… ⌘K Testing Agent Browser Discovery To review Tests Blocks Executions Campaigns Defects Instance Applications/,
    );
    assert.match(text, /Keyboard shortcuts \? page Agent To review Tests Executions More$/);
  });
});

describe("the counts of the menu", () => {
  it("say beside À relire and Tests how many tests wait for a review and how many failed, in their tones, and nothing for none or before the instance told", () => {
    const counted = render(createElement(Shell, { route: at("#/agent"), counts: { review: 11, tests: 12 } }));
    const review =
      '<span class="oq-count oq-count-primary" title="11 tests à relire"><span aria-hidden="true">11</span><span class="oq-visually-hidden">11 tests à relire</span></span>';
    assert.ok(counted.includes(`À relire</span>${review}</a>`));
    assert.ok(counted.includes('Tests</span><span class="oq-count oq-count-ko" title="12 tests échoués">'));
    // The tabs of a phone carry them too, on the icon of their entry.
    assert.equal(counted.match(/class="oq-count /g)?.length, 4);
    assert.match(
      counted,
      /<span class="tab-icon"><svg [^>]*>.*?<\/svg><span class="oq-count oq-count-primary" title="11 tests à relire">.*?<\/span><\/span><\/span><span class="tab-label">À relire<\/span>/,
    );
    assert.match(render(createElement(Shell, { route: at("#/agent"), counts: { review: 1, tests: 1 } })), /title="1 test à relire".*title="1 test échoué"/);
    assert.doesNotMatch(render(createElement(Shell, { route: at("#/agent"), counts: { review: 0, tests: 0 } })), /oq-count/);
    assert.doesNotMatch(render(createElement(Shell, { route: at("#/agent") })), /oq-count/);
  });

  it("leave the shell of a page over the whole window without a menu to count in", () => {
    const bare = render(createElement(Shell, { route: at("#/executions/trace?id=e&path=a"), bare: true, unreachable: true, counts: { review: 1, tests: 1 } }));
    assert.match(bare, /^<div class="shell bare"><div class="env" role="alert">/);
    assert.doesNotMatch(bare, /oq-count|shell-sidebar/);
  });
});

describe("the screen of the other entries", () => {
  it("lists, under the heading of their group, the entries the tabs of a phone leave out, each a row that opens it", () => {
    const html = render(createElement(MoreScreen, { project: "lakeside-tests", facts: {} }));
    // Before the instance told anything, no entry says where it stands.
    assert.equal(
      textOf(html),
      "Plus lakeside-tests Recette Navigateur Découverte Blocs Campagnes Anomalies Instance Applications Connaissances Mémoire Configuration",
    );
    assert.deepEqual(linksOf(html), [
      "#/browser",
      "#/discovery",
      "#/blocks",
      "#/campaigns",
      "#/defects",
      "#/applications",
      "#/knowledge",
      "#/memory",
      "#/configuration",
    ]);
    assert.match(
      html,
      /<section class="more-group" aria-labelledby="more-testing"><h2 id="more-testing" class="grp">Recette<\/h2><div class="more-list"><a class="more-link" href="#\/browser">/,
    );
  });

  it("says where each entry stands in a sentence, as much as the instance told, and nothing for the memory and the settings", () => {
    const told = (facts: Parameters<typeof MoreScreen>[0]["facts"]) => textOf(render(createElement(MoreScreen, { project: "lakeside-tests", facts })));
    assert.equal(
      told({ domains: 11, plannedCampaigns: 0, openDefects: 0, applications: 4, sources: 19 }),
      "Plus lakeside-tests · 4 applications Recette Navigateur Découverte 11 domaines cartographiés Blocs Campagnes Aucune campagne planifiée Anomalies Aucune anomalie ouverte Instance Applications 4 applications Connaissances 19 sources Mémoire Configuration",
    );
    assert.match(
      told({ domains: 1, plannedCampaigns: 1, openDefects: 1, applications: 1, sources: 1 }),
      /1 domaine cartographié .* 1 campagne planifiée .* 1 anomalie ouverte .* 1 application .* 1 source /,
    );
    assert.match(
      told({ domains: 0, plannedCampaigns: 2, openDefects: 3, applications: 0, sources: 0 }),
      /Aucun domaine cartographié .* 2 campagnes planifiées .* 3 anomalies ouvertes .* Aucune application .* Aucune source /,
    );
    // What the instance did not tell leaves its entry without a sentence.
    assert.match(told({ openDefects: 2 }), /^Plus lakeside-tests Recette Navigateur Découverte Blocs Campagnes Anomalies 2 anomalies ouvertes Instance/);
  });
});

/**
 * A session of the agents, opened at the start of the day.
 *
 * @param state - Where its work is.
 * @param paused - Whether a person paused it.
 * @returns The session.
 */
function sessionIn(state: Session["state"], paused = false): Session {
  return {
    id: `${state}-${String(paused)}`,
    openedAt: "2026-12-05T22:52:02.096Z",
    lastEventAt: "2026-12-05T23:56:18.481Z",
    state,
    ...(paused ? { paused: true } : {}),
  };
}

describe("the mark of the console", () => {
  it("counts the sessions of the agents at work: those running or queued that no person paused, none before they are listed", () => {
    assert.equal(busyOf(undefined), 0);
    assert.equal(busyOf([sessionIn("running"), sessionIn("queued"), sessionIn("running", true), sessionIn("completed"), sessionIn("interrupted")]), 2);
  });

  it("stands alone at rest, its light in the tone of what is done", () => {
    assert.equal(
      render(createElement(AgentsMark, { busy: 0 })),
      '<span class="oq-mark oq-mark-md oq-mark-idle" role="img" aria-label="Agents disponibles"><span class="oq-mark-face"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.5 3.5 7.5-8.5"></path></svg></span><span class="oq-mark-light"></span></span>',
    );
  });

  it("stacks a card behind itself for each session at work, three at most, and names how many there are", () => {
    const one = render(createElement(AgentsMark, { busy: 1 }));
    assert.match(
      one,
      /^<span class="oq-mark oq-mark-md oq-mark-busy" role="img" aria-label="1 session des agents en cours"><span class="oq-mark-card"><\/span><span class="oq-mark-face">/,
    );
    const five = render(createElement(AgentsMark, { busy: 5 }));
    assert.match(five, /aria-label="5 sessions des agents en cours"/);
    assert.equal(five.match(/class="oq-mark-card"/g)?.length, 3);
  });

  it("tells, in the shell, how many sessions are at work: by the mark in the bar of a phone, in words over the menu", () => {
    const html = render(createElement(Shell, { route: at("#/"), busy: 2 }, null));
    assert.match(
      html,
      /<a class="brand" href="#\/agent"><span class="oq-mark oq-mark-md oq-mark-busy" role="img" aria-label="2 sessions des agents en cours">/,
    );
    assert.match(html, /<span class="oq-mark oq-mark-md oq-mark-busy" aria-hidden="true">.*?<small class="busy">2 sessions des agents en cours<\/small>/);
  });
});
