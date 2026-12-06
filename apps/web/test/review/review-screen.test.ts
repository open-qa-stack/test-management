import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ReviewQueue, TestProposal } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { reviewHref, reviewPlaceOf } from "../../src/review/review-paths.ts";
import { ReviewScreen, type ReviewControls } from "../../src/review/review-screen.tsx";
import { parseRoute } from "../../src/routing/route.ts";
import { linksOf, render, textOf } from "../render.ts";
import { ASIDE, POLICY, PROPOSAL, QUEUE, QUOTE } from "./review-fixture.ts";

/** The screen of an address, with what the instance told of the queue and of the test shown, as HTML. */
const screen = (hash: string, queue: PolledState<ReviewQueue> = { value: QUEUE }, proposal?: PolledState<TestProposal>, controls?: ReviewControls): string =>
  render(
    createElement(ReviewScreen, {
      project: "lakeside-tests",
      route: parseRoute(hash),
      place: reviewPlaceOf(parseRoute(hash)),
      queue,
      ...(proposal === undefined ? {} : { proposal }),
      ...(controls === undefined ? {} : { controls }),
    }),
  );

/** What the person does on the screen, which a static rendering never calls. */
const CONTROLS: ReviewControls = {
  validate: () => assert.fail("nothing is validated"),
  setAside: () => assert.fail("nothing is set aside"),
  restore: () => assert.fail("nothing is put back in review"),
  correct: () => assert.fail("no correction is asked"),
  pending: false,
};

describe("the place of the review in the address", () => {
  it("is the view of the new tests, every test whatever its remarks and the first one by default, and is written back the same", () => {
    assert.deepEqual(reviewPlaceOf(parseRoute("#/review")), { view: "new" });
    assert.deepEqual(reviewPlaceOf(parseRoute("#/review?view=elsewhere&remarks=some&id=")), { view: "new" });
    const place = reviewPlaceOf(parseRoute(`#/review?view=set_aside&remarks=with&id=${ASIDE.id}`));
    assert.deepEqual(place, { view: "set_aside", remarks: "with", id: ASIDE.id });
    assert.equal(reviewHref(place), `#/review?view=set_aside&remarks=with&id=${ASIDE.id}`);
    assert.equal(reviewHref({ view: "new" }), "#/review");
  });
});

describe("the review of the tests the agents wrote", () => {
  it("says it reads the queue until the instance told it, and why it could not", () => {
    assert.equal(textOf(screen("#/review", {})), "À relire Lecture des tests à relire Ils apparaissent dès que l’instance a répondu.");
    assert.match(textOf(screen("#/review", { unread: "L’instance ne répond pas." })), /Lecture des tests à relire L’instance ne répond pas\.$/);
    // Once told, the queue stays shown while the instance does not answer, with why.
    assert.match(textOf(screen("#/review", { value: QUEUE, unread: "L’instance ne répond pas." })), /Écartés 1 L’instance ne répond pas\. Tous 2/);
  });

  it("tells how many tests and remarks wait, lists the views as tabs and the tests by application, the first one shown on its card", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const html = screen("#/review", { value: QUEUE }, { value: PROPOSAL });
    nameApplications([]);
    const text = textOf(html);
    assert.match(text, /^À relire 2 tests conçus par les agents 1 remarque J K pour passer d’un test à l’autre Nouveaux tests 2 Mises à jour 0 Écartés 1 /);
    assert.match(
      text,
      / Tous 2 Avec remarques 1 Sans remarque 1 Policy Management 2 A quote expires after thirty days Fonctionnel · Web 1 1 remarque Edit the dates of a policy Fonctionnel · Visuel 0 0 remarque 2 tests /,
    );
    assert.match(
      text,
      / Réussi à la conception conçu le 27 nov\.(?: 2026)? à \d\d:\d\d · 3 essais · quotes › quote-expiry A quote expires after thirty days Policy Management · Fonctionnel Web /,
    );
    assert.match(
      text,
      / Intention Verify that a quote older than thirty days shows as expired\. Demandé : The expiry of the quotes\. Sources : policy-specs — Quotes, policy-management Étape 1 Open the quotes Attendu : The quotes show Étape 2 Open the quote of 1 October Attendu : It shows Expired Attendu : Its price is no longer shown /,
    );
    assert.match(text, / 1 remarque de l’agent relecteur 1 Remarque 1 Code line 12 Use a role in place of the text\. PW-LOC-01 /);
    assert.match(
      text,
      / Code du test 2 fichiers apps\/policy-management\/tests\/quotes\/quote-expiry\/quote-expiry\.spec\.ts \+42 .* apps\/policy-management\/pages\/quotes-page\.ts \+6 .* Its last run passed\.$/,
    );
    assert.deepEqual(linksOf(html).slice(0, 6), [
      "#/review",
      "#/review?view=updates",
      "#/review?view=set_aside",
      "#/review",
      "#/review?remarks=with",
      "#/review?remarks=without",
    ]);
    assert.ok(linksOf(html).includes(`#/review?id=${POLICY.id}`));
    // The views are tabs under the head, the group of the test shown open, the test shown marked, the remarks counted in the tone that asks.
    assert.match(html, /<nav class="oq-tabs" aria-label="Vues de la relecture"><a class="oq-tab" href="#\/review" aria-current="page">/);
    assert.match(html, /<details class="review-group" open=""><summary class="review-group-head">/);
    assert.match(html, /<a class="oq-row oq-row-inset oq-row-wrap oq-row-link" href="#\/review\?id=11111111[^"]*" aria-current="true">/);
    assert.match(html, /<span class="oq-count oq-count-primary" title="1 remarque">/);
    // A phone shows the list alone until a test is chosen, then the test under a link back to the list.
    assert.match(html, /<div class="review-layout rooted">/);
    assert.match(screen(`#/review?id=${QUOTE.id}`, { value: QUEUE }, {}), /<div class="review-layout">/);
    // The code is folded, file by file, the gestures shown and inactive until the console can make them.
    assert.match(
      html,
      /<details class="review-file"><summary><span class="mono grow">apps\/policy-management\/tests\/quotes\/quote-expiry\/quote-expiry\.spec\.ts<\/span><span class="review-file-added">\+42<\/span><\/summary>/,
    );
    assert.equal(html.match(/<button type="button" class="btn[^"]*" disabled=""/g)?.length, 3);
  });

  it("shows the test the address names, says it reads it until told, and goes back to the first for one no longer listed", () => {
    assert.match(textOf(screen(`#/review?id=${POLICY.id}`, { value: QUEUE }, {})), /2 tests Lecture du test…$/);
    assert.match(
      textOf(screen(`#/review?id=${POLICY.id}`, { value: QUEUE }, { unread: "Aucun test écrit par les agents ne porte plus cet identifiant." })),
      /2 tests Aucun test écrit/,
    );
    assert.match(screen("#/review?id=gone", { value: QUEUE }, {}), new RegExp(`href="#/review\\?id=${QUOTE.id}" aria-current="true"`));
  });

  it("narrows the tests by their remarks, and says when none of the view is kept", () => {
    const narrowed = screen("#/review?remarks=without", { value: QUEUE }, {});
    assert.match(textOf(narrowed), /Tous 2 Avec remarques 1 Sans remarque 1 policy-management 1 Edit the dates of a policy /);
    assert.doesNotMatch(textOf(narrowed), /A quote expires/);
    assert.ok(linksOf(narrowed).includes(`#/review?remarks=without&id=${POLICY.id}`));
    assert.match(textOf(screen("#/review?remarks=with", { value: QUEUE }, {})), /policy-management 1 A quote expires after thirty days /);
    const none = screen("#/review?view=set_aside&remarks=without");
    assert.match(textOf(none), /Aucun résultat pour ces filtres Aucun test de cette vue ne correspond à ce filtre\. Effacer les filtres$/);
    assert.ok(linksOf(none).includes("#/review?view=set_aside"));
  });

  it("lists the tests of an application together, in the order the queue first names each", () => {
    const other = { ...POLICY, id: "44444444-4444-4444-8444-444444444444", title: "Request a quote", application: "customer-self-service" };
    const queue = { tests: [QUOTE, other, POLICY], counts: { inReview: 3, setAside: 0, updates: 0 } };
    assert.match(
      textOf(screen("#/review", { value: queue }, {})),
      / policy-management 2 A quote expires after thirty days .* Edit the dates of a policy .* customer-self-service 1 Request a quote /,
    );
    // The group of the test shown is open, the others folded.
    assert.equal(screen("#/review", { value: queue }, {}).match(/<details class="review-group" open="">/g)?.length, 1);
  });

  it("lists the tests set aside, each card with why, and says when none is", () => {
    const aside = {
      ...PROPOSAL,
      ...ASIDE,
      decision: {
        id: ASIDE.id,
        status: "set_aside",
        at: "2026-11-27T10:00:00.000Z",
        reason: "covered",
        coveredBy: "apps/x.spec.ts",
        note: "Same steps.",
        version: 1,
      },
    } as const;
    const text = textOf(screen("#/review?view=set_aside", { value: QUEUE }, { value: aside }));
    assert.match(text, /Écartés 1 Tous 1 Avec remarques 1 Sans remarque 0 policy-management 1 List the quotes /);
    assert.match(
      text,
      / Réussi à la conception conçu le .* Écarté List the quotes policy-management · Fonctionnel Web Remettre en relecture Écarté : déjà couvert — apps\/x\.spec\.ts · Same steps\. Intention/,
    );
    const bare = { ...aside, decision: { id: ASIDE.id, status: "set_aside", at: "2026-11-27T10:00:00.000Z", reason: "wrong_level", version: 1 } } as const;
    assert.match(textOf(screen("#/review?view=set_aside", { value: QUEUE }, { value: bare })), / Écarté : pas au bon niveau Intention/);
    // A test set aside is put back in review, and is neither validated nor set aside again.
    const gestures = screen("#/review?view=set_aside", { value: QUEUE }, { value: aside }, CONTROLS);
    assert.match(gestures, /<div class="review-actions"><button type="button" class="btn">Remettre en relecture<\/button><\/div>/);
    assert.doesNotMatch(gestures, /Valider/);
    assert.match(screen("#/review?view=set_aside", { value: QUEUE }, { value: aside }), /<button type="button" class="btn" disabled="">Remettre en relecture</);
    const pending = screen("#/review?view=set_aside", { value: QUEUE }, { value: aside }, { ...CONTROLS, pending: true, refusal: "No." });
    assert.match(textOf(pending), /No\. Remise en relecture… Écarté : déjà couvert/);
    const none = { tests: [QUOTE], counts: { inReview: 1, setAside: 0, updates: 0 } };
    assert.match(textOf(screen("#/review?view=set_aside", { value: none })), /Aucun test écarté Les tests que vous écartez restent consultables ici\.$/);
  });

  it("says when every test is reviewed, with a session to start, and that the updates are still to come", () => {
    const reviewed = screen("#/review", { value: { tests: [ASIDE], counts: { inReview: 0, setAside: 1, updates: 0 } } });
    assert.match(textOf(reviewed), /Tout est relu Aucun test n’attend votre décision\. .* Démarrer une session$/);
    assert.ok(linksOf(reviewed).includes("#/agent"));
    assert.match(textOf(screen("#/review?view=updates")), /Aucune mise à jour Les mises à jour de tests proposées par les agents apparaîtront ici\.$/);
  });

  it("lists the updates in a view of their own, out of the new tests, each card telling it and the text it rewrites", () => {
    const update = { ...QUOTE, update: true as const };
    const queue = { tests: [update, POLICY, ASIDE], counts: { inReview: 2, setAside: 1, updates: 1 } };
    const updates = textOf(screen("#/review?view=updates", { value: queue }, { value: { ...PROPOSAL, update: true, before: 'test("Old");\n' } }));
    assert.match(updates, /Nouveaux tests 1 Mises à jour 1 Écartés 1 /);
    assert.match(updates, / 3 essais · quotes › quote-expiry Mise à jour proposée /);
    assert.match(updates, /quote-expiry\.spec\.ts avant test\("Old"\);/);
    assert.match(textOf(screen("#/review", { value: queue })), /Edit the dates of a policy/);
    assert.doesNotMatch(textOf(screen("#/review", { value: queue }, { value: PROPOSAL })), /Mise à jour proposée| avant /);
  });

  it("tells an update that changes a block, with how many tests follow it, in the list and on its card, which opens the block", () => {
    const blocks = [
      { path: "apps/policy-management/blocks/quotes.ts", application: "policy-management", names: ["openQuote", "answerQuote"], tests: 3 },
      { path: "apps/policy-management/blocks/policies.ts", application: "policy-management", names: ["openPolicy"], tests: 1 },
    ];
    const update = { ...QUOTE, update: true as const, blocks };
    const queue = { tests: [update, POLICY], counts: { inReview: 2, setAside: 0, updates: 1 } };
    const html = screen("#/review?view=updates", { value: queue }, { value: { ...PROPOSAL, update: true, blocks } });
    const text = textOf(html);
    assert.match(text, / Fonctionnel · Web · bloc · 4 tests concernés /);
    assert.match(text, / quote-expiry Mise à jour proposée bloc /);
    assert.match(
      text,
      /Bloc modifié : openQuote, answerQuote, dans apps\/policy-management\/blocks\/quotes\.ts · 3 tests le suivent Bloc modifié : openPolicy, dans apps\/policy-management\/blocks\/policies\.ts · 1 test le suit /,
    );
    assert.ok(linksOf(html).includes("#/blocks?file=apps%2Fpolicy-management%2Fblocks%2Fquotes.ts&block=openQuote"));
    // The tests that use the blocks ran again: the counts, then each test, a failure first.
    const replayed = [
      { path: "apps/policy-management/tests/a.spec.ts", verdict: "passed" as const },
      { path: "apps/policy-management/tests/b.spec.ts", verdict: "failed" as const, failedStep: "2. Answer the quote" },
      { path: "journeys/quote-to-policy.spec.ts", verdict: "passed" as const },
      { path: "apps/policy-management/tests/c.spec.ts", verdict: "skipped" as const },
    ];
    assert.match(
      textOf(screen("#/review?view=updates", { value: queue }, { value: { ...PROPOSAL, update: true, blocks, replayed } })),
      / Effet rejoué 4 tests qui utilisent le bloc, rejoués sans agent : 1 échoué · 1 ignoré · 2 réussis Échoué apps\/policy-management\/tests\/b\.spec\.ts — 2\. Answer the quote Ignoré apps\/policy-management\/tests\/c\.spec\.ts Réussi apps\/policy-management\/tests\/a\.spec\.ts Réussi journeys\/quote-to-policy\.spec\.ts 1 remarque de l’agent relecteur/,
    );
    assert.doesNotMatch(text, /Effet rejoué/);
    assert.doesNotMatch(textOf(screen("#/review", { value: QUEUE }, { value: PROPOSAL })), /Bloc modifié| bloc ·/);
  });

  it("tells the blocks a test proposes, the applications a journey crosses, and the blocks to validate before it", () => {
    const request = {
      application: "customer-self-service",
      name: "requestQuote",
      title: "Request a quote",
      path: "apps/customer-self-service/blocks/quotes.ts",
      reason: "No block requests a quote.",
    };
    const proposing = textOf(screen("#/review", { value: QUEUE }, { value: { ...PROPOSAL, newBlocks: [request] } }));
    assert.match(
      proposing,
      / Blocs proposés avec ce test bloc Request a quote requestQuote · customer-self-service · apps\/customer-self-service\/blocks\/quotes\.ts — No block requests a quote\. Ils entrent dans le dépôt avec lui ; un test qui les utilise est validé après lui\. /,
    );
    const borrowed = [
      {
        application: "customer-self-service",
        name: "requestQuote",
        path: request.path,
        proposal: "t1",
        title: "A customer requests a quote",
        status: "in_review" as const,
      },
      {
        application: "policy-management",
        name: "answerQuote",
        path: "apps/policy-management/blocks/quotes.ts",
        proposal: "t2",
        title: "A quote is answered",
        status: "validated" as const,
      },
    ];
    const journey = { ...PROPOSAL, applications: ["customer-self-service", "policy-management"], borrowed };
    const html = screen("#/review", { value: QUEUE }, { value: journey });
    assert.match(textOf(html), / A quote expires after thirty days customer-self-service policy-management · Fonctionnel /);
    assert.match(
      textOf(html),
      /Utilise le bloc customer-self-service\/requestQuote, proposé avec « A customer requests a quote » · à valider d’abord Utilise le bloc policy-management\/answerQuote, proposé avec « A quote is answered » · validé /,
    );
    assert.ok(linksOf(html).includes("#/review?id=t1"));
    assert.doesNotMatch(textOf(screen("#/review", { value: QUEUE }, { value: PROPOSAL })), /Blocs proposés|customer-self-service|Utilise le bloc/);
  });

  it("tells a visual test that failed while designed, and a test no agent reviewed, which has no remark", () => {
    const { brief: _, ...withoutBrief }: TestProposal = { ...PROPOSAL, ...POLICY, remarks: [] };
    const text = textOf(screen(`#/review?id=${POLICY.id}`, { value: QUEUE }, { value: withoutBrief }));
    assert.match(
      text,
      / Échoué à la conception conçu le .* policies › policy-edit non relu Edit the dates of a policy policy-management · Fonctionnel Visuel /,
    );
    assert.match(text, / Avis de l’agent relecteur Aucun agent ne l’a relu\. /);
    assert.doesNotMatch(text, /Demandé :/);
    const coherent = { ...PROPOSAL, remarks: [{ about: "coherence", where: "step 2", what: "It does not check the price." }] } as TestProposal;
    const html = screen("#/review", { value: QUEUE }, { value: coherent });
    assert.match(textOf(html), / 1 remarque de l’agent relecteur 1 Remarque 1 Cohérence step 2 It does not check the price\. Code du test/);
    assert.match(html, /<b class="review-remark-coherence">Cohérence<\/b>/);
    const quiet = { ...PROPOSAL, remarks: [] } as TestProposal;
    assert.match(textOf(screen("#/review", { value: QUEUE }, { value: quiet })), / Avis de l’agent relecteur Aucune remarque des agents qui l’ont relu\. /);
    const bare = { ...PROPOSAL, steps: [{ action: "Open the quotes", expects: [] }], files: [] } as TestProposal;
    assert.match(textOf(screen("#/review", { value: QUEUE }, { value: bare })), / Étape 1 Open the quotes 1 remarque/);
  });

  it("gives the gestures of a test to review, opens the panel that sets it aside, and tells what came of a decision", () => {
    const html = screen("#/review", { value: QUEUE }, { value: PROPOSAL }, CONTROLS);
    // Set aside and ask for a correction open their panels, validate is a button.
    assert.ok(linksOf(html).includes("#/review?panel=set-aside"));
    assert.match(
      html,
      /<button type="button" class="btn primary" aria-keyshortcuts="V" title="Touche V"><svg[^>]*><path[^>]*\/><\/svg>Valider le test<\/button>/,
    );
    assert.match(html, /<a class="btn" href="#\/review\?panel=correct" aria-keyshortcuts="C" title="Touche C">Faire corriger la remarque<\/a>/);
    assert.match(html, /<a class="btn review-set-aside-gesture" href="[^"]+" aria-keyshortcuts="E" title="Touche E">Écarter<\/a>/);
    const several = { ...PROPOSAL, remarks: [PROPOSAL.remarks[0]!, { ...PROPOSAL.remarks[0]!, where: "line 14" }] };
    assert.match(textOf(screen("#/review", { value: QUEUE }, { value: several }, CONTROLS)), /Faire corriger les 2 remarques/);
    assert.match(textOf(screen("#/review", { value: QUEUE }, { value: { ...PROPOSAL, remarks: [] } }, CONTROLS)), /Valider le test Faire corriger Écarter/);
    const panel = textOf(screen("#/review?panel=set-aside", { value: QUEUE }, { value: PROPOSAL }, CONTROLS));
    assert.match(
      panel,
      /Écarter « A quote expires after thirty days » Pourquoi l’écarter Déjà couvert par un autre test Hors périmètre Oracle incorrect : il ne vérifie pas ce qu’il faut Pas au bon niveau de la pyramide Le test qui le couvre déjà Son chemin dans le dépôt, si vous l’écartez comme déjà couvert\. Précision Ne plus proposer ce scénario Gardé dans la Mémoire comme refus, pour la conception des tests de cette application ; modifiable ensuite\. Réversible : le test reste consultable dans « Écartés »\. Annuler Écarter ce test$/,
    );
    // Under way, the gestures wait; refused, they say why; kept, the screen says what came of it.
    const pending = screen("#/review?panel=set-aside", { value: QUEUE }, { value: PROPOSAL }, { ...CONTROLS, pending: true });
    assert.match(
      pending,
      /<button type="button" class="btn primary" disabled="" aria-keyshortcuts="V" title="Touche V"><svg[^>]*><path[^>]*\/><\/svg>Validation…<\/button>/,
    );
    assert.match(pending, /<button type="submit" form="review-set-aside" class="btn primary" disabled="">/);
    const refused = { ...CONTROLS, refusal: "Ce test ne peut pas entrer dans le dépôt maintenant." };
    assert.match(
      textOf(screen("#/review", { value: QUEUE }, { value: PROPOSAL }, refused)),
      / Ce test ne peut pas entrer dans le dépôt maintenant\. Valider le test Faire corriger la remarque Écarter Intention/,
    );
    assert.match(textOf(screen("#/review", { value: QUEUE }, { value: PROPOSAL }, { ...CONTROLS, told: "Écarté." })), /Écartés 1 Écarté\. Tous 2/);
    // Without what makes them, the panel cannot be submitted; a test set aside has no gesture, and opens no panel.
    assert.match(
      screen("#/review?panel=set-aside", { value: QUEUE }, { value: PROPOSAL }),
      /<button type="submit" form="review-set-aside" class="btn primary" disabled="">/,
    );
    const aside = { ...PROPOSAL, status: "set_aside" } as const;
    const set = textOf(screen("#/review?panel=set-aside", { value: QUEUE }, { value: aside }, CONTROLS));
    assert.doesNotMatch(set, /Valider|Pourquoi l’écarter/);
    assert.match(
      screen("#/review", { value: QUEUE }, { value: PROPOSAL }, { ...CONTROLS, pending: true }),
      /<button type="button" class="btn" disabled="" aria-keyshortcuts="C">/,
    );
  });

  it("asks for the correction of a test in its panel, with starters, and shows a test in correction, and what was asked of one", () => {
    const panel = screen("#/review?panel=correct", { value: QUEUE }, { value: PROPOSAL }, CONTROLS);
    assert.match(
      textOf(panel),
      /Demander une correction A quote expires after thirty days Dites à l’agent ce qu’il faut changer\. .* Consigne Par exemple : .* \+ changer l’oracle de données \+ ajouter un cas limite \+ renommer le test Mémoriser comme consigne Gardée dans la Mémoire pour la conception des tests de cette application, modifiable ensuite\. La session repart dans ses garde-fous habituels\. Annuler Envoyer au concepteur$/,
    );
    assert.match(panel, /<textarea id="review-instruction" name="instruction" maxLength="2000" rows="5" required=""/);
    assert.match(
      screen("#/review?panel=correct", { value: QUEUE }, { value: PROPOSAL }),
      /<button type="submit" form="review-correct" class="btn primary" disabled="">/,
    );
    assert.match(
      screen("#/review?panel=correct", { value: QUEUE }, { value: PROPOSAL }, { ...CONTROLS, pending: true }),
      /<button type="submit" form="review-correct" class="btn primary" disabled="">Envoi…<\/button>/,
    );
    const decision = { id: PROPOSAL.id, status: "in_correction", at: "2026-11-27T10:00:00.000Z", instruction: "Use Max.", session: "s1", version: 1 } as const;
    const correcting = { ...PROPOSAL, status: "in_correction", decision } as const;
    const queue = { ...QUEUE, tests: QUEUE.tests.map((test) => (test.id === PROPOSAL.id ? { ...test, status: "in_correction" as const } : test)) };
    const shown = screen("#/review?panel=correct", { value: queue }, { value: correcting }, CONTROLS);
    // A test in correction stays among the new tests, without gestures nor panel, and leads to the session that corrects it.
    assert.match(textOf(shown), / · En correction /);
    assert.match(textOf(shown), / quote-expiry En correction A quote expires .* Correction demandée : « Use Max\. » Suivre la correction Intention/);
    assert.ok(linksOf(shown).includes("#/agent/sessions/s1"));
    assert.doesNotMatch(textOf(shown), /Valider|Consigne/);
    // Back in review, it keeps what was asked.
    assert.match(
      textOf(screen("#/review", { value: QUEUE }, { value: { ...PROPOSAL, decision } }, CONTROLS)),
      /Correction demandée : « Use Max\. » Lire la session/,
    );
  });
});
