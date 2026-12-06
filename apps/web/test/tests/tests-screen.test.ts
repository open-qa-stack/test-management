import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import { TestsScreen, shownTests, testsHref, verdictOf, type TestsControls, type TestsScreenProps } from "../../src/tests/tests-screen.tsx";
import type { LastVerdict } from "@open-qa-stack/domain/sessions";
import { INITIAL_TESTS, type TestsState } from "../../src/tests/tests-state.ts";
import { parseRoute } from "../../src/routing/route.ts";
import { linksOf, render, textOf } from "../render.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { TESTS } from "./tests-fixture.ts";

/** What the person does on the screen, which a static rendering never calls. */
const CONTROLS: TestsControls = { search: () => assert.fail("nothing is searched"), group: () => assert.fail("nothing is grouped") };

/** What came of the tests last: the detail of a policy failed, the home page of the customers passed, the edit form was flaky. */
const VERDICTS: readonly LastVerdict[] = [
  {
    path: TESTS[1]!.path,
    title: TESTS[1]!.title,
    verdict: "failed",
    ranAt: "2026-11-27T19:42:00.000Z",
    environment: "local",
    failure: { message: "The amount reads 250 CHF", step: { number: 1, title: "Open the policy" }, expected: "hidden", received: "visible" },
  },
  { path: TESTS[0]!.path, title: TESTS[0]!.title, verdict: "passed", ranAt: "2026-11-27T19:40:00.000Z", environment: "local" },
  { path: TESTS[2]!.path, title: TESTS[2]!.title, verdict: "flaky", ranAt: "2026-11-27T19:41:00.000Z", environment: "local" },
];

/** A relaunch at rest, which a static rendering never asks for. */
const OFFER = { state: { environments: [], pending: false }, onLaunch: () => assert.fail("nothing is run") };

/** The screen of an address in a state, as HTML, with what came of the tests last when given. */
const screen = (hash: string, state: TestsState = { tests: TESTS }, verdicts?: readonly LastVerdict[], more: Partial<TestsScreenProps> = {}): string =>
  render(
    createElement(TestsScreen, {
      project: "lakeside-tests",
      route: parseRoute(hash),
      state,
      controls: CONTROLS,
      ...(verdicts === undefined ? {} : { verdicts }),
      ...more,
    }),
  );

/** The part of a page from the first mark given on. */
const from = (html: string, mark: string): string => html.slice(html.indexOf(mark));

describe("the tests of the repository", () => {
  it("says it reads the tests until the instance listed them, and why it could not", () => {
    assert.equal(textOf(screen("#/tests", INITIAL_TESTS)), "Tests Lecture des tests Ils apparaissent dès que l’instance a répondu.");
    assert.match(textOf(screen("#/tests", { unread: "L’instance ne répond pas." })), /Lecture des tests L’instance ne répond pas\.$/);
  });

  it("says the repository holds no test yet", () => {
    assert.match(
      textOf(screen("#/tests", { tests: [] })),
      /Aucun test pour l’instant Les tests du dépôt de tests apparaissent ici dès qu’une session de l’agent en a écrit/,
    );
  });

  it("says under its title how many tests and applications there are, how many failed and how many never ran", () => {
    assert.match(textOf(screen("#/tests", { tests: TESTS }, VERDICTS)), /^Tests 4 tests 2 applications 1 échoué 1 jamais exécuté Applications/);
    assert.match(screen("#/tests", { tests: TESTS }, VERDICTS), /<span class="oq-meta-item"><span class="tests-ko">1 échoué<\/span><\/span>/);
    assert.match(textOf(screen("#/tests")), /^Tests 4 tests 2 applications 4 jamais exécutés Applications/);
  });

  it("lists every test grouped by application, each with what came of it last, its level and what it tests", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const text = textOf(screen("#/tests", { tests: TESTS }, VERDICTS));
    nameApplications([]);
    assert.match(
      text,
      /Tous les tests Filtrer 4 tests · 1 échoué · 1 jamais exécuté customer-management 1 Customer Management answers Réussi le 27 nov\. à \d\d:40 · Vérification rapide · Web Policy Management 2 Display the detail of a policy The amount reads 250 CHF · Fonctionnel · Web Compare the edit form of a policy Instable le 27 nov\. à \d\d:41 · Fonctionnel · Visuel Sans application 1 A test by hand Pas encore exécuté · Web$/,
    );
    const html = screen("#/tests", { tests: TESTS }, VERDICTS);
    assert.match(html, /<span class="oq-outcome-icon oq-outcome-icon-failed" role="img" aria-label="Échoué">/);
    assert.match(html, /<span class="oq-outcome-icon oq-outcome-icon-flaky" role="img" aria-label="Instable">/);
    assert.match(html, /<span class="oq-outcome-icon oq-outcome-icon-not-run" role="img" aria-label="Pas encore exécuté">/);
    assert.equal(verdictOf({ ...TESTS[1]!, title: "Another title" }, VERDICTS), undefined);
  });

  it("says a failure the report tells nothing of by its step, or in a word", () => {
    const stepped: readonly LastVerdict[] = [{ ...VERDICTS[0]!, failure: { step: { number: 1, title: "Open the policy" } } }];
    assert.match(textOf(screen("#/tests", { tests: TESTS }, stepped)), /Display the detail of a policy Échec à l’étape 1 · Fonctionnel/);
    const bare: readonly LastVerdict[] = [{ path: TESTS[1]!.path, title: TESTS[1]!.title, verdict: "failed", ranAt: "2026-11-27T19:42:00.000Z" }];
    assert.match(textOf(screen("#/tests", { tests: TESTS }, bare)), /Display the detail of a policy Échoué · Fonctionnel/);
  });

  it("links a level, an outcome, the words of a search and the way the tree ranges the tests, and none of empty words", () => {
    assert.deepEqual(
      [
        testsHref(),
        testsHref({ level: "smoke", search: "" }),
        testsHref({ search: "a b" }),
        testsHref({ level: "smoke", outcome: "failed", search: "a" }),
        testsHref({ by: "level", level: "smoke" }),
        testsHref({ group: "level", whole: "functional" }),
        testsHref({ type: "web", outcome: "failed" }),
      ],
      [
        "#/tests",
        "#/tests?level=smoke",
        "#/tests?q=a+b",
        "#/tests?level=smoke&outcome=failed&q=a",
        "#/tests?by=level&level=smoke",
        "#/tests?group=level&whole=functional",
        "#/tests?outcome=failed&type=web",
      ],
    );
  });

  it("keeps the tests of the choice of the tree, of the filters and of the words of a search, and says when none matches", () => {
    const titles = (hash: string): readonly string[] => shownTests(TESTS, parseRoute(hash), VERDICTS).map((test) => test.title);
    assert.deepEqual(titles("#/tests?q=EDIT%20visual"), ["Compare the edit form of a policy"]);
    assert.deepEqual(titles("#/tests?level=smoke"), ["Customer Management answers"]);
    assert.deepEqual(titles("#/tests?outcome=failed"), ["Display the detail of a policy"]);
    assert.deepEqual(titles("#/tests?outcome=passed"), ["Customer Management answers", "Compare the edit form of a policy"]);
    assert.deepEqual(titles("#/tests?outcome=never"), ["A test by hand"]);
    assert.equal(titles("#/tests?outcome=other").length, 4);
    assert.deepEqual(titles("#/tests?app=policy-management&domain=policies&type=web"), ["Display the detail of a policy", "Compare the edit form of a policy"]);
    assert.deepEqual(titles("#/tests?type=api"), []);
    assert.match(textOf(screen("#/tests?q=nothing")), /Aucun test ne correspond Cherchez d’autres mots, ou choisissez un autre niveau\.$/);
  });

  it("groups the tests by application, by domain under an application, by functionality under a domain, or as the address says", () => {
    const groups = (hash: string) => [...screen(hash).matchAll(/<h3 class="tests-group-head"><span>(.*?)<\/span>/g)].map((group) => group[1]);
    assert.deepEqual(groups("#/tests"), ["customer-management", "policy-management", "Sans application"]);
    assert.deepEqual(groups("#/tests?app=policy-management"), ["policies"]);
    assert.deepEqual(groups("#/tests?app=policy-management&domain=policies"), ["policy-detail", "policy-edit"]);
    assert.deepEqual(groups("#/tests?group=domain"), ["policies", "Sans domaine"]);
    assert.deepEqual(groups("#/tests?group=level"), ["Vérification rapide", "Fonctionnel", "Sans niveau"]);
    assert.deepEqual(groups("#/tests?group=feature"), ["policy-detail", "policy-edit", "Sans fonctionnalité"]);
    assert.deepEqual(groups("#/tests?group=nothing"), groups("#/tests"));
  });

  it("heads the list with what the tree chose, the application of a domain over it", () => {
    const head = (hash: string): string => textOf(from(screen(hash, { tests: TESTS }, VERDICTS), '<div class="tests-head">')).split(" Filtrer")[0]!;
    assert.equal(head("#/tests"), "Tous les tests");
    assert.equal(head("#/tests?app=policy-management"), "policy-management");
    assert.equal(head("#/tests?app=policy-management&domain=policies"), "policy-management policies");
    assert.equal(head("#/tests?level=smoke"), "Vérification rapide");
    assert.equal(head("#/tests?outcome=never"), "Jamais exécutés");
    assert.match(textOf(screen("#/tests?app=policy-management", { tests: TESTS }, VERDICTS)), /Filtrer 2 tests · 1 échoué · tous exécutés policies 2/);
  });

  it("shows the first ten tests of a group, then the link that shows the others, and every one of the group the address names", () => {
    const many = Array.from({ length: 12 }, (_, at) => ({ ...TESTS[0]!, title: `Answers ${at + 1}`, path: `apps/customer-management/tests/a-${at}.spec.ts` }));
    const html = screen("#/tests", { tests: many });
    assert.equal([...html.matchAll(/class="oq-row oq-row-inset/g)].length, 10);
    assert.match(html, /<a class="tests-more" href="#\/tests\?whole=customer-management">Afficher les 2 autres<\/a>/);
    assert.equal([...screen("#/tests?whole=customer-management", { tests: many }).matchAll(/class="oq-row oq-row-inset/g)].length, 12);
    assert.match(textOf(screen("#/tests", { tests: many.slice(0, 11) })), /Afficher l’autre/);
  });

  it("filters the list in a panel: the words of a search, what came of the tests, their level, their type, and how they are grouped", () => {
    assert.ok(linksOf(screen("#/tests?q=policy")).includes("#/tests?q=policy&panel=levels"));
    const html = screen("#/tests?level=functional&panel=levels", { tests: TESTS }, VERDICTS);
    assert.match(
      textOf(from(html, "Filtrer les tests")),
      /Dernier résultat Tous 4 Échoués 1 Réussis 2 Jamais exécutés 1 Niveau Tous les niveaux 4 Vérification rapide 1 Fonctionnel 2 Parcours métier 0 Entre applications 0 De bout en bout 0 Grouper par Application Domaine Fonctionnalité Niveau/,
    );
    assert.match(html, /<form class="tests-search" role="search"><input type="search" aria-label="Chercher un titre, un chemin ou un tag"/);
    // A choice keeps the panel open, and the filters chosen before it.
    assert.match(
      html,
      /<a class="row tests-level-row on" href="#\/tests\?level=functional&amp;panel=levels" aria-current="page"><span class="tests-radio" aria-hidden="true"><\/span>/,
    );
    assert.ok(linksOf(html).includes("#/tests?level=functional&outcome=failed&panel=levels"));
    assert.match(screen("#/tests?group=level&panel=levels"), /<option value="level" selected="">Niveau<\/option>/);
    assert.doesNotMatch(screen("#/tests"), /tests-level-row/);
  });

  it("offers the choice of what the tests test where the repository holds both kinds", () => {
    const api = { ...TESTS[1]!, path: "apps/policy-management/tests/api/policies/policy-detail/read-policy.spec.ts", title: "Read a policy", kind: "api" };
    const both = { tests: [...TESTS, api] };
    assert.match(textOf(screen("#/tests?panel=levels", both)), /Type Tous les types 5 Web 4 API 1/);
    assert.match(textOf(screen("#/tests", both)), /Read a policy Pas encore exécuté · Fonctionnel · API/);
    assert.match(
      screen("#/tests?type=web&panel=levels", both),
      /<a class="row tests-level-row on" href="#\/tests\?type=web&amp;panel=levels" aria-current="page">/,
    );
    assert.doesNotMatch(textOf(screen("#/tests?panel=levels")), /Tous les types/);
  });

  it("gives a level the console does not know as its tag says it", () => {
    assert.match(textOf(screen("#/tests", { tests: [{ ...TESTS[0]!, level: "exploratory" }] })), /exploratory/);
  });

  it("offers to run every test again, the tests that failed, and those of the folder chosen, only where the page can", () => {
    const relaunch = OFFER.state;
    const html = screen("#/tests?app=policy-management", { tests: TESTS }, VERDICTS, {
      relaunch,
      onRelaunch: OFFER.onLaunch,
      relaunchAll: relaunch,
      onRelaunchAll: OFFER.onLaunch,
      folder: OFFER,
    });
    // The run of the failures stands among the actions from a tablet, and under the tree on a phone.
    assert.equal(textOf(html).match(/Rejouer l’échec/g)?.length, 2);
    assert.match(html, /<div class="actions">.*Tout rejouer.*tests-relaunch-failures tests-wide/s);
    assert.match(
      html,
      /<button type="submit" class="btn iconed" title="Relance tous les tests du dépôt\." aria-label="Tout rejouer">.*<span class="relaunch-label">Tout rejouer<\/span>/s,
    );
    assert.match(textOf(from(html, '<div class="tests-head">')), /Filtrer Exécuter le dossier/);
    // The folder runs once the tree chose an application; no failure, no run of the failures.
    assert.doesNotMatch(textOf(screen("#/tests", { tests: TESTS }, VERDICTS, { folder: OFFER })), /Exécuter le dossier/);
    assert.doesNotMatch(textOf(screen("#/tests", { tests: TESTS }, [], { relaunch, onRelaunch: OFFER.onLaunch })), /Rejouer/);
    assert.doesNotMatch(textOf(screen("#/tests", { tests: [] }, [], { relaunchAll: relaunch, onRelaunchAll: OFFER.onLaunch })), /Tout rejouer/);
  });
});

describe("the panes of the screen of the tests", () => {
  it("trees the applications, the one chosen unfolded on its domains with their failures, then the views", () => {
    const html = screen("#/tests?app=policy-management&domain=policies", { tests: TESTS }, VERDICTS);
    const tree = from(html, '<nav class="oq-tree"');
    assert.match(
      textOf(tree),
      /^Tous les tests 1 1 test échoué customer-management policy-management 1 1 test échoué policies 1 1 test échoué Vues Échoués 1 1 test échoué Jamais exécutés /,
    );
    assert.match(tree, /<a class="oq-tree-item oq-tree-item-nested" href="#\/tests\?app=policy-management&amp;domain=policies" aria-current="page">/);
    assert.match(tree, /<a class="oq-tree-item oq-tree-item-open" href="#\/tests\?app=policy-management">/);
    assert.match(tree, /<a class="oq-tree-item" href="#\/tests">/);
    assert.match(screen("#/tests?outcome=never"), /<a class="oq-tree-item" href="#\/tests\?outcome=never" aria-current="page">/);
    assert.match(screen("#/tests"), /<a class="oq-tree-item" href="#\/tests" aria-current="page">/);
    // An application whose tests tell no domain holds no folder.
    assert.match(screen("#/tests"), /<a class="oq-tree-item" href="#\/tests\?app=customer-management"><span class="oq-tree-toggle"><\/span>/);
  });

  it("ranges the tree by level when asked, each level that holds tests with its failures, keeping that range from choice to choice", () => {
    const html = screen("#/tests?by=level&level=functional", { tests: TESTS }, VERDICTS);
    assert.match(textOf(from(html, '<nav class="oq-tree"')), /^Tous les tests 1 1 test échoué Vérification rapide Fonctionnel 1 1 test échoué Vues/);
    assert.match(html, /<a class="oq-tree-item" href="#\/tests\?by=level&amp;level=functional" aria-current="page">/);
    assert.match(html, /<a class="oq-filter" href="#\/tests\?by=level" aria-current="true">Niveaux<\/a>/);
    assert.match(html, /<a class="oq-filter" href="#\/tests">Applications<\/a>/);
  });

  it("says nothing of applications a repository of tests made by hand crosses none of, nor of tests never run once all ran", () => {
    const html = screen("#/tests", { tests: [TESTS[3]!] }, [
      { path: TESTS[3]!.path, title: TESTS[3]!.title, verdict: "passed", ranAt: "2026-11-27T19:40:00.000Z", environment: "local" },
    ]);
    assert.match(textOf(html), /^Tests 1 test Applications/);
  });

  it("dates the failures of a phone by the latest of them, whatever their order", () => {
    const later = { ...VERDICTS[0]!, path: TESTS[0]!.path, title: TESTS[0]!.title, ranAt: "2026-11-28T08:15:00.000Z" };
    const html = screen("#/tests", { tests: TESTS }, [later, VERDICTS[0]!]);
    assert.match(textOf(from(html, '<div class="tests-nav-list">')), /Échoués depuis l’exécution du 28 nov\. à \d\d:15 2 2 tests échoués/);
  });

  it("lists the same entries on cards for a phone, which opens the list only once something is chosen", () => {
    const html = screen("#/tests", { tests: TESTS }, VERDICTS);
    assert.match(html, /<div class="tests-layout rooted">/);
    assert.match(
      textOf(from(html, '<div class="tests-nav-list">')),
      /^customer-management 1 test policy-management 2 tests 1 1 test échoué Vues Échoués depuis l’exécution du 27 nov\. à \d\d:42 1 1 test échoué Jamais exécutés 1 test /,
    );
    assert.match(html, /<span class="oq-monogram-light oq-monogram-light-ko">/);
    assert.match(screen("#/tests?by=level&panel=levels"), /<div class="tests-layout rooted">/);
    assert.match(screen("#/tests?app=policy-management"), /<div class="tests-layout">/);
    assert.match(textOf(from(screen("#/tests"), '<div class="tests-nav-list">')), /Vues Échoués Jamais exécutés 4 tests/);
  });

  it("previews the test chosen beside the list: what came of it and when, why it failed, its actions, and what it checks, the step it failed at marked", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const failed = screen(`#/tests?test=${encodeURIComponent(TESTS[1]!.path)}`, { tests: TESTS }, VERDICTS, { previewed: OFFER });
    nameApplications([]);
    assert.match(failed, /<div class="tests-layout previewing">/);
    assert.match(failed, /<a class="oq-row oq-row-inset oq-row-link" href="[^"]+" aria-current="true">/);
    const preview = from(failed, '<aside class="tests-preview"');
    assert.match(
      textOf(preview),
      /^Échoué le 27 nov\. à \d\d:42 Display the detail of a policy Policy Management · Fonctionnel Web The amount reads 250 CHF Échec à l’étape 1 Rejouer Fiche Ce que vérifie le test 1 Open the policy of the customer Attendu : hidden, obtenu : visible Non conforme : The amount reads 250 CHF 2 Read its amounts Non jouée, l’étape 1 a échoué$/,
    );
    assert.match(preview, /<a class="btn ghost sm tests-preview-close" href="#\/tests" aria-label="Fermer le test">/);
    assert.match(preview, /<a class="oq-button oq-button-secondary" href="#\/tests\/view\?path=/);
    assert.match(preview, /<li class="oq-step oq-step-failed">/);
    assert.match(
      textOf(screen(`#/tests?test=${encodeURIComponent(TESTS[0]!.path)}`, { tests: TESTS }, VERDICTS)),
      /Réussi le 27 nov\. à \d\d:40 Customer Management answers customer-management · Vérification rapide Web Fiche/,
    );
    assert.match(textOf(screen(`#/tests?test=${encodeURIComponent(TESTS[3]!.path)}`)), /Pas encore exécuté A test by hand Web Fiche Ce que vérifie le test$/);
    const unstepped: readonly LastVerdict[] = [{ ...VERDICTS[0]!, failure: {} }];
    assert.match(
      textOf(screen(`#/tests?test=${encodeURIComponent(TESTS[1]!.path)}`, { tests: TESTS }, unstepped)),
      /Échoué Le rapport ne dit pas à quelle étape\./,
    );
    assert.doesNotMatch(screen("#/tests?test=nowhere.spec.ts"), /tests-preview|previewing/);
  });

  it("tells the calls an API test makes at each step", () => {
    const api = { ...TESTS[1]!, kind: "api", requests: [["GET policies"], []] };
    const text = textOf(screen(`#/tests?test=${encodeURIComponent(api.path)}`, { tests: [api] }));
    assert.match(text, /API Fiche Ce que vérifie le test 1 Open the policy of the customer GET policies 2 Read its amounts$/);
  });
});
