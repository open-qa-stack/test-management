import assert from "node:assert/strict";
import { createElement } from "react";
import { beforeAll, describe, it } from "vitest";
import type { JourneyReading } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { executionHref } from "../../src/executions/executions-paths.ts";
import { journeyHref } from "../../src/journeys/journey-paths.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { JourneyScreen, type JourneyControls } from "../../src/journeys/journey-screen.tsx";
import type { Reaches } from "../../src/journeys/journey-verdict.ts";
import { parseRoute } from "../../src/routing/route.ts";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { JOURNEY, JOURNEY_PATH, NEVER_RUN } from "./journey-fixture.ts";

beforeAll(() => nameApplications(JOURNEY.applications.map(({ id, name }) => ({ id, name }) as never)));

const AT = "2026-12-05T10:00:00.000Z";
const REACHABLE: Reaches = {
  "http://localhost:3000": { check: { state: "answers", url: "http://localhost:3000", status: 200 }, at: AT },
  "http://localhost:3010": { check: { state: "answers", url: "http://localhost:3010", status: 302 }, at: AT },
};

/** The screen of the journey, with what the instance told and what the console found of its addresses. */
const node = (journey: PolledState<JourneyReading> = { value: JOURNEY }, reaches?: Reaches, controls?: JourneyControls) =>
  createElement(JourneyScreen, {
    path: JOURNEY_PATH,
    title: "Quote to policy",
    journey,
    ...(reaches === undefined ? {} : { reaches }),
    ...(controls === undefined ? {} : { controls }),
  });

const screen = (...args: Parameters<typeof node>): string => render(node(...args));

const CONTROLS: JourneyControls = { relaunch: { environments: ["local"], pending: false }, onLaunch: () => {}, retry: () => {} };

describe("the address of the screen of a journey", () => {
  it("is under that of the blocks, and names the journey by its path", () => {
    const route = parseRoute(journeyHref(JOURNEY_PATH));
    assert.deepEqual([route.path, route.query["path"]], [["blocks", "journey"], JOURNEY_PATH]);
  });
});

describe("the screen of a journey", () => {
  it("heads with its title, its verdict, the applications it crosses, its latest run and its path; Run is its primary action beside asking the agent", () => {
    const html = screen({ value: JOURNEY }, REACHABLE, CONTROLS);
    assert.match(
      textOf(html),
      /^Blocs Blocs \/ Parcours Quote to policy Demander à l’agent Exécuter .*échoué transverse · 3 applications · dernier run le 5 déc\. 2026.* journeys\/customer-self-service\/quotes\/quote-to-policy\.spec\.ts Enchaînement/,
    );
    assert.match(html, /<span class="oq-tag[^"]*">transverse · 3 applications<\/span>/);
    assert.match(html, /<button type="submit" class="btn primary"[^>]*>.*Exécuter/);
  });

  it("lists the blocks in the order of the calls, numbered from 1, each with its application, its call, where an input not given by a block comes from, outputs, duration and state, and the relays between them", () => {
    const html = screen({ value: JOURNEY }, REACHABLE);
    const text = textOf(html);
    assert.match(html, /<ol class="journey-links">/);
    assert.match(
      text,
      /Enchaînement 4 blocs · 3 applications exécuté comme un seul test Playwright Ajouter un bloc 1 Sign in Customer Self-Service 1,2 s réussi signIn\(customer\) customer ← customers\.max 2 Request a quote Customer Self-Service 4,1 s réussi requestQuote\(type\) type ← "home" → quoteRequestId Relais vérifié · Customer Self-Service → Policy Management 900 ms réussi 3 Answer a quote Policy Management 3,6 s réussi answerQuote\(quoteRequestId\) Relais vérifié · Policy Management → Customer Self-Service 30,0 s échoué 4 Accept a quote Customer Self-Service non joué acceptQuote\(quoteRequestId\) → policyId Données/,
    );
    // A block opens its card among the blocks; a block is added in a panel; the agent is asked about the journey.
    const links = linksOf(html);
    assert.ok(links.includes(`${journeyHref(JOURNEY_PATH)}&panel=add`));
    assert.ok(links.includes("#/blocks?file=apps%2Fcustomer-self-service%2Fblocks%2Fquotes.ts&block=requestQuote"));
    assert.ok(links.some((href) => href.startsWith("#/agent?request=") && href.includes("quote-to-policy.spec.ts")));
    // Nothing of the chain can be moved: no item is draggable.
    assert.doesNotMatch(html, /draggable/);
  });

  it("tells the data passed on, with the block that gives it back or the test data, and those that read it", () => {
    assert.match(
      textOf(screen()),
      /Données qui circulent customers\.max jeu de données · lu par le bloc 1 quoteRequestId produit par le bloc 2 · lu par les blocs 3, 4 Une sortie de bloc est la seule façon/,
    );
    assert.match(textOf(screen({ value: { ...JOURNEY, data: [] } })), /Données qui circulent Aucune donnée ne passe d’un bloc à un autre\./);
  });

  it("tells each application crossed with its address on the environment shown, whether it answers and when it was asked; one down blocks the journey", () => {
    const down: Reaches = { ...REACHABLE, "http://localhost:3010": { check: { state: "timeout", url: "http://localhost:3010" }, at: AT } };
    const text = textOf(screen({ value: JOURNEY }, down));
    assert.match(text, /bloqué transverse/);
    assert.match(
      text,
      /Applications traversées · local Customer Self-Service http:\/\/localhost:3000 joignable \d\d:\d\d:\d\d Policy Management http:\/\/localhost:3010 injoignable \d\d:\d\d:\d\d Customer Management aucune adresse Si une application est indisponible/,
    );
    assert.match(textOf(screen({ value: JOURNEY }, { "http://localhost:3000": { at: AT } })), /localhost:3000 vérification…/);
    assert.match(textOf(screen({ value: { ...NEVER_RUN, applications: [] } })), /Applications traversées Si une application/);
  });

  it("shows a journey never run with no duration nor state, and one that calls no block", () => {
    const never = { ...NEVER_RUN, chain: JOURNEY.chain.map(({ passage: _passage, ...link }) => link) };
    const text = textOf(screen({ value: never }));
    assert.match(text, /non joué transverse · 3 applications · jamais joué .* Enchaînement/);
    assert.match(text, /1 Sign in Customer Self-Service jamais joué signIn\(customer\) customer ← customers\.max 2/);
    const bare = { ...JOURNEY, chain: [{ ...JOURNEY.chain[0]!, inputs: [], outputs: [] }] } as JourneyReading;
    assert.doesNotMatch(screen({ value: bare }), /journey-flows/);
    assert.match(
      textOf(screen({ value: { ...JOURNEY, chain: [] } })),
      /exécuté comme un seul test Playwright Ajouter un bloc Ce parcours n’appelle aucun bloc\./,
    );
  });

  it("tells its latest run in its history, which opens its execution, and leads to all the executions", () => {
    const html = screen();
    assert.match(textOf(html), /Historique Tout voir Échoué 5 déc\. 2026.* local Applications traversées/);
    assert.ok(linksOf(html).includes("#/executions"));
    assert.ok(linksOf(html).includes(executionHref(JOURNEY.passage!.execution)));
    assert.match(textOf(screen({ value: NEVER_RUN })), /Historique Tout voir jamais joué Applications traversées/);
  });

  it("invents no chain for a journey that cannot be read", () => {
    const text = textOf(screen({ value: { ...JOURNEY, chain: [], unreadable: true } }));
    assert.match(text, /Ce parcours ne peut pas être lu Une erreur de syntaxe empêche de lire son code : aucun enchaînement n’est inventé\.$/);
    assert.doesNotMatch(text, /Enchaînement/);
  });

  it("says it is read until the instance answered, why it could not, with a way to ask again, and keeps what it read", () => {
    assert.equal(textOf(screen({})), "Blocs Blocs / Parcours Quote to policy Demander à l’agent Lecture du parcours Il apparaît dès que l’instance a répondu.");
    let retried = 0;
    const tree = node({ unread: "L’instance ne répond pas." }, undefined, { ...CONTROLS, retry: () => (retried += 1) });
    assert.match(textOf(render(tree)), /Lecture du parcours L’instance ne répond pas\. Réessayer$/);
    const [retry] = elementsOf(tree, "button").filter((button) => button["type"] === "button");
    (retry!["onClick"] as () => void)();
    assert.equal(retried, 1);
    assert.doesNotMatch(textOf(screen({ unread: "L’instance ne répond pas." })), /Réessayer/);
    assert.match(
      textOf(screen({ value: JOURNEY, unread: "L’instance ne répond pas." })),
      /dernier run le .*\.spec\.ts L’instance ne répond pas\. Enchaînement/,
    );
  });

  it("names the journey by its path until its title is told", () => {
    assert.match(textOf(render(createElement(JourneyScreen, { path: JOURNEY_PATH, journey: {} }))), /^Blocs Blocs \/ Parcours journeys\/customer-self-service/);
  });
});
