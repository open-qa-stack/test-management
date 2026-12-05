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
    assert.deepEqual(blocksFilterOf(parseRoute(blocksHref(filter))), { review: undefined, ...filter });
    assert.deepEqual(blocksFilterOf(parseRoute("#/blocks?file=a.ts")), { review: undefined, application: undefined, search: undefined, opened: undefined });
    assert.equal(blocksHref({ review: true }), "#/blocks?view=review");
    assert.equal(blocksFilterOf(parseRoute("#/blocks?view=review")).review, true);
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
      /Identifiant : 0b6f4c1e-8a7d-4a43-9b0e-2f1d7c5e9a10 Fills the form of a quote and sends it\. Entrées type : "car" \| "home" Pré-requis Aucun : aucun test ni parcours ne lui donne la sortie d’un autre bloc\. Lu dans les tests et les parcours qui l’appellent : un pré-requis arrive toujours par une entrée\. Sortie string Ce que fait le bloc · 3 étapes Open the form Choose the type Send it Appel dans un test requestQuote\(page: Page, type: "car" \| "home"\) => Promise<string>/,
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
      /Entrées Aucune, en dehors de la page\. Pré-requis Aucun .* Sortie Rien : le bloc ne renvoie pas de valeur\. .* Aucun test ni parcours ne l’utilise encore\. Code du bloc export const openPolicy/,
    );
    assert.doesNotMatch(unused, /Modifier ce bloc|Identifiant|Ce que fait le bloc/);
    assert.doesNotMatch(textOf(screen(`#/blocks?file=${encodeURIComponent(SIGN_IN.path)}&block=signIn`)), /voir l/);
  });

  it("tell the blocks a block needs before it, each opening its own panel, with the input it gives", () => {
    const requires = [{ application: SIGN_IN.application, name: SIGN_IN.name, title: SIGN_IN.title, path: SIGN_IN.path, input: "type", data: "session" }];
    const catalog = { ...CATALOG, items: [{ ...REQUEST_QUOTE, requires }, OPEN_POLICY, SIGN_IN] };
    const html = screen(`#/blocks?file=${encodeURIComponent(REQUEST_QUOTE.path)}&block=requestQuote`, { value: catalog });
    assert.match(textOf(html), /Pré-requis Sign in \(customer-self-service\) · donne type Lu dans les tests/);
    assert.ok(linksOf(html).includes(blocksHref({ opened: { path: SIGN_IN.path, name: SIGN_IN.name } })));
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

  it("list in a view of their own the blocks the tests to review create or change, each leading to its test, and mark a block a change waits for", () => {
    const review = [
      {
        application: "billing",
        name: "payOrder",
        path: "apps/billing/blocks/pay.ts",
        title: "Pay an order",
        change: "new" as const,
        proposal: { id: "t1", title: "Pay" },
      },
      {
        application: REQUEST_QUOTE.application,
        name: REQUEST_QUOTE.name,
        path: REQUEST_QUOTE.path,
        change: "update" as const,
        proposal: { id: "t2", title: "Fix quotes" },
      },
    ];
    const at = (hash: string, catalog: BlockCatalog = CATALOG) =>
      render(createElement(BlocksScreen, { project: "lakeside-tests", filter: blocksFilterOf(parseRoute(hash)), catalog: { value: catalog }, review }));
    const all = at("#/blocks");
    assert.match(textOf(all), /Tous 3 .* À relire 2/);
    assert.equal(all.match(/>à relire</g)?.length, 1);
    const listed = at("#/blocks?view=review");
    assert.match(
      textOf(listed),
      /À relire 2 Les blocs que des tests encore à relire créent ou modifient .* Pay an order payOrder Voir « Pay » billing proposé par l’agent requestQuote requestQuote Voir « Fix quotes » customer-self-service modification à relire/,
    );
    assert.ok(linksOf(listed).includes("#/review?id=t1"));
    assert.ok(linksOf(listed).includes("#/review?view=updates&id=t2"));
    assert.doesNotMatch(listed, /role="search"/);
    assert.match(listed, /class="chip on" href="#\/blocks\?view=review" aria-current="page"/);
    // A new block shows in the view though the catalogue holds no block yet.
    assert.match(textOf(at("#/blocks?view=review", { items: [], anomalies: [], journeys: [] })), /Tous 0 À relire 2 .* Pay an order/);
    // Without a block to review, the view says so, and the catalogue offers no view of them.
    const none = render(
      createElement(BlocksScreen, { project: "lakeside-tests", filter: blocksFilterOf(parseRoute("#/blocks?view=review")), catalog: { value: CATALOG } }),
    );
    assert.match(textOf(none), /Aucun bloc à relire Aucun test en relecture ne crée ni ne modifie de bloc\./);
    assert.doesNotMatch(textOf(screen("#/blocks")), /À relire/);
  });

  it("narrow the blocks with the search form of the person", () => {
    const search = () => undefined;
    const [form] = elementsOf(node("#/blocks", { value: CATALOG }, { search }), "form");
    assert.equal(form!["onSubmit"], search);
  });
});
