import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { BlockCatalog } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { blocksFilterOf, blocksHref } from "../../src/blocks/blocks-paths.ts";
import { BlocksScreen, flowOf, type BlocksControls } from "../../src/blocks/blocks-screen.tsx";
import { parseRoute } from "../../src/routing/route.ts";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { CATALOG, OPEN_POLICY, REQUEST_QUOTE, SIGN_IN } from "./blocks-fixture.ts";

/** The screen of an address, with what the instance told. */
const node = (hash: string, catalog: PolledState<BlockCatalog> = { value: CATALOG }, controls?: BlocksControls) =>
  createElement(BlocksScreen, {
    project: "lakeside-tests",
    filter: blocksFilterOf(parseRoute(hash)),
    catalog,
    ...(controls === undefined ? {} : { controls }),
  });

/** The screen of an address as HTML. */
const screen = (hash: string, catalog?: PolledState<BlockCatalog>, controls?: BlocksControls): string => render(node(hash, catalog, controls));

describe("the address of the screen of the blocks", () => {
  it("keeps the application, the words searched and the block opened, and is written back the same", () => {
    const filter = { application: "policy-management", search: "open policy", opened: { path: OPEN_POLICY.path, name: OPEN_POLICY.name } };
    assert.deepEqual(blocksFilterOf(parseRoute(blocksHref(filter))), filter);
    assert.deepEqual(blocksFilterOf(parseRoute("#/blocks?file=a.ts")), { application: undefined, search: undefined, opened: undefined });
    assert.deepEqual([blocksHref(), blocksHref({ application: "", search: "" })], ["#/blocks", "#/blocks"]);
  });
});

describe("the blocks of the test repository", () => {
  it("say they are read until the instance told them, and why it could not, with when the catalogue shown was read", () => {
    assert.equal(textOf(screen("#/blocks", {})), "Blocs Lecture des blocs Ils apparaissent dès que l’instance a répondu.");
    assert.match(textOf(screen("#/blocks", { unread: "L’instance ne répond pas." })), /Lecture des blocs L’instance ne répond pas\.$/);
    assert.match(
      textOf(screen("#/blocks", { value: CATALOG, unread: "L’instance ne répond pas." })),
      /d’en écrire un\. L’instance ne répond pas\. Catalogue lu le 26 nov\. 2026, .* Tous 3/,
    );
  });

  it("say there are none yet, and where a block is written", () => {
    assert.match(
      textOf(screen("#/blocks", { value: { items: [], anomalies: [], journeys: [] } })),
      /Aucun bloc pour l’instant Un bloc est une fonction du dossier blocks/,
    );
  });

  it("list a view per application with how many it holds, and each block with what it takes and gives back, its uses and how it last ended, and when the catalogue was read", () => {
    const html = screen("#/blocks");
    assert.match(
      textOf(html),
      /avant d’en écrire un\. Catalogue lu le 26 nov\. 2026, [\d:]+ ; il est relu au démarrage, après chaque exécution et à chaque synchronisation du dépôt\. Tous 3/,
    );
    assert.match(
      textOf(html),
      /Tous 3 customer-self-service 2 policy-management 1 Bloc Application Entrées → sortie Utilisé par État Request a quote requestQuote customer-self-service \(type\) → string 4 usages Réussi Open a policy openPolicy policy-management \(\) → void 0 usage Échoué Sign in signIn customer-self-service \(email\) → void 1 usage Jamais exécuté/,
    );
    assert.match(
      textOf(html),
      /Tenus à l’écart du catalogue apps\/policy-management\/blocks\/policies\.ts › helper — ne renvoie pas son étape, test\.step apps\/policy-management\/blocks\/broken\.ts — ne peut pas être lu$/,
    );
    assert.ok(linksOf(html).includes("#/blocks?app=policy-management"));
    assert.ok(linksOf(html).includes("#/agent"));
    assert.equal(flowOf(REQUEST_QUOTE), "(type) → string");
  });

  it("narrow to an application and to the words searched, in the name, the flow or the types, and say when none matches", () => {
    assert.match(textOf(screen("#/blocks?app=policy-management")), /Bloc Application .* Open a policy openPolicy/);
    assert.doesNotMatch(textOf(screen("#/blocks?app=policy-management")), /Request a quote/);
    assert.doesNotMatch(textOf(screen("#/blocks", { value: { ...CATALOG, anomalies: [], journeys: [] } })), /Tenus à l’écart/);
    const searched = textOf(screen("#/blocks?q=CAR%20%20quote"));
    assert.match(searched, /Request a quote/);
    assert.doesNotMatch(searched, /Sign in signIn/);
    assert.match(textOf(screen("#/blocks?q=void&app=customer-self-service")), /Sign in signIn/);
    const none = screen("#/blocks?app=policy-management&q=nothing");
    assert.match(textOf(none), /Aucun bloc ne correspond Effacer la recherche/);
    assert.ok(linksOf(none).includes("#/blocks?app=policy-management"));
  });

  it("open a block in a panel: where it lives, what it does, takes and gives back, its steps, how a test calls it, who uses it, what a change runs again, and its code folded", () => {
    const html = screen(`#/blocks?app=customer-self-service&q=quote&file=${encodeURIComponent(REQUEST_QUOTE.path)}&block=requestQuote`);
    const text = textOf(html);
    assert.match(text, /Request a quote Bloc de customer-self-service, une fonction TypeScript de apps\/customer-self-service\/blocks\/quotes\.ts/);
    assert.match(
      text,
      /Identifiant : 0b6f4c1e-8a7d-4a43-9b0e-2f1d7c5e9a10 Fills the form of a quote and sends it\. Entrées type : "car" \| "home" Sortie string Ce que fait le bloc · 3 étapes Open the form Choose the type Send it Appel dans un test requestQuote\(page: Page, type: "car" \| "home"\) => Promise<string>/,
    );
    assert.match(
      text,
      /Utilisé par 3 test\(s\) · 1 parcours .*a\.spec\.ts .*b\.spec\.ts .*c\.spec\.ts voir l’autre journeys\/quote-to-policy\.spec\.ts Modifier ce bloc relance 3 test\(s\) et 1 parcours\. .* Code du bloc export function requestQuote/,
    );
    assert.match(html, /<details class="config-advanced block-code"><summary>Code du bloc<\/summary><pre class="block-code-lines code mono">/);
    assert.match(text, /return test\.step\("Request a quote", async \(\) => type\);/);
    assert.ok(linksOf(html).includes("#/blocks?app=customer-self-service&q=quote"));
    // A journey that uses the block opens its own screen.
    assert.ok(linksOf(html).includes("#/blocks/journey?path=journeys%2Fquote-to-policy.spec.ts"));
    assert.equal(html.match(/<tr class="on">/g)?.length, 1);
    assert.match(html, /aria-current="true"/);
    const unused = textOf(screen(`#/blocks?file=${encodeURIComponent(OPEN_POLICY.path)}&block=openPolicy`));
    assert.match(
      unused,
      /Entrées Aucune, en dehors de la page\. Sortie Rien : le bloc ne renvoie pas de valeur\. .* Aucun test ni parcours ne l’utilise encore\. Code du bloc export const openPolicy/,
    );
    assert.doesNotMatch(unused, /Modifier ce bloc|Identifiant|Ce que fait le bloc/);
    assert.doesNotMatch(textOf(screen(`#/blocks?file=${encodeURIComponent(SIGN_IN.path)}&block=signIn`)), /voir l/);
  });

  it("name a test that uses a block by its title, over its path, once the instance told the tests", () => {
    const tests = [{ path: REQUEST_QUOTE.usedBy.tests[0]!, title: "Quotes › asks a car quote", steps: [], tags: [], applications: ["customer-self-service"] }];
    const html = render(
      createElement(BlocksScreen, {
        project: "lakeside-tests",
        filter: blocksFilterOf(parseRoute(`#/blocks?file=${encodeURIComponent(REQUEST_QUOTE.path)}&block=requestQuote`)),
        catalog: { value: CATALOG },
        tests,
      }),
    );
    assert.match(
      html,
      /<li class="small"><a href="#\/tests\/view\?path=apps%2Fcustomer-self-service%2Ftests%2Fquotes%2Fa\.spec\.ts">Quotes › asks a car quote<\/a><span class="mono muted block-use-path">apps\/customer-self-service\/tests\/quotes\/a\.spec\.ts<\/span><\/li>/,
    );
    assert.match(html, /<li class="mono small"><a href="[^"]*b\.spec\.ts">apps\/customer-self-service\/tests\/quotes\/b\.spec\.ts<\/a><\/li>/);
  });

  it("narrow the blocks with the search form of the person", () => {
    const search = () => undefined;
    const [form] = elementsOf(node("#/blocks", { value: CATALOG }, { search }), "form");
    assert.equal(form!["onSubmit"], search);
  });
});
