import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import { TestsScreen, testsHref, verdictOf, type TestsControls } from "../../src/tests/tests-screen.tsx";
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
    failure: { step: { number: 1, title: "Open the policy" }, expected: "hidden", received: "visible" },
  },
  { path: TESTS[0]!.path, title: TESTS[0]!.title, verdict: "passed", ranAt: "2026-11-27T19:40:00.000Z", environment: "local" },
  { path: TESTS[2]!.path, title: TESTS[2]!.title, verdict: "flaky", ranAt: "2026-11-27T19:41:00.000Z", environment: "local" },
];

/** The screen of an address in a state, as HTML, with what came of the tests last when given. */
const screen = (hash: string, state: TestsState = { tests: TESTS }, verdicts?: readonly LastVerdict[]): string =>
  render(
    createElement(TestsScreen, {
      project: "lakeside-tests",
      route: parseRoute(hash),
      state,
      controls: CONTROLS,
      ...(verdicts === undefined ? {} : { verdicts }),
    }),
  );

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

  it("lists every test application by application, each by its name, with its level, its kind, its domain and functionality, and its steps", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const text = textOf(screen("#/tests"));
    nameApplications([]);
    // A test that never ran tells it, with no date of a last execution.
    assert.match(text, /^Tests 4 tests dans le dépôt 4 tests Tous les tests customer-management Policy Management Vues Échoués Réussis Tous 4/);
    // A phone reads the facts of a test under its title, with its domain; a wider screen beside it, its domain and functionality under it.
    assert.match(
      text,
      /customer-management 1 test 1 test Customer Management answers Vérification rapide · 1 étape Vérification rapide 1 étape Pas encore exécuté/,
    );
    assert.match(
      text,
      /Policy Management 2 tests 2 tests Display the detail of a policy policies › policy-detail Fonctionnel · 2 étapes · policies Fonctionnel 2 étapes Pas encore exécuté Compare the edit form of a policy policies › policy-edit Fonctionnel · 1 étape · policies · Visuel Fonctionnel Visuel 1 étape/,
    );
    // A test without a tag is listed all the same, under no application.
    assert.match(text, /Sans application 1 test 1 test A test by hand 0 étape/);
  });

  it("narrows the tests to a level and to the words of a search, which the address keeps, and says when none matches", () => {
    // Each test opens its preview beside the list, by its path, keeping the filters.
    assert.deepEqual(
      linksOf(screen("#/tests?q=detail")).filter((link) => link.includes("test=")),
      ["#/tests?test=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail-nominal.spec.ts&q=detail"],
    );
    assert.deepEqual(
      linksOf(screen("#/tests?q=policy")).filter((link) => !link.includes("test=")),
      [
        "#/tests",
        "#/tests?app=customer-management",
        "#/tests?app=policy-management",
        "#/tests?outcome=failed",
        "#/tests?outcome=passed",
        "#/tests?q=policy",
        "#/tests?outcome=failed&q=policy",
        "#/tests?outcome=passed&q=policy",
        "#/tests?q=policy&panel=levels",
        "#/tests?q=policy",
        "#/tests?level=smoke&q=policy",
        "#/tests?level=functional&q=policy",
        "#/tests?level=business&q=policy",
        "#/tests?level=cross-application&q=policy",
        "#/tests?level=end-to-end&q=policy",
      ],
    );
    const functional = textOf(screen("#/tests?level=functional"));
    assert.match(
      functional,
      /Tous les niveaux 4 Vérification rapide 1 Fonctionnel 2 Parcours métier 0 Entre applications 0 De bout en bout 0 policy-management 2 tests/,
    );
    assert.doesNotMatch(functional, /Customer Management answers/);
    assert.match(screen("#/tests?level=functional"), /<a class="chip on" href="#\/tests\?level=functional" aria-current="page">/);
    const searched = textOf(screen("#/tests?q=EDIT%20visual"));
    assert.match(searched, /policy-management 1 test 1 test Compare the edit form of a policy/);
    assert.match(textOf(screen("#/tests?q=nothing")), /Aucun test ne correspond Cherchez d’autres mots, ou choisissez un autre niveau\.$/);
  });

  it("links a level, an outcome and the words of a search, and none of empty words", () => {
    assert.deepEqual(
      [testsHref(), testsHref({ level: "smoke", search: "" }), testsHref({ search: "a b" }), testsHref({ level: "smoke", outcome: "failed", search: "a" })],
      ["#/tests", "#/tests?level=smoke", "#/tests?q=a+b", "#/tests?level=smoke&outcome=failed&q=a"],
    );
  });

  it("says what came of each test last, a failure in its tone, and counts the failures of each application", () => {
    const html = screen("#/tests", { tests: TESTS }, VERDICTS);
    const text = textOf(html);
    // The last execution tells when, and against what: in a sentence from a tablet, in short on a phone.
    assert.match(
      text,
      /^Tests 4 tests dans le dépôt · dernière exécution le 27 nov\. à \d\d:42, en local 4 tests · joués le 27 nov\. à \d\d:42 · local Tous les tests 1 1 test échoué customer-management policy-management 1 1 test échoué Vues Échoués 1 1 test échoué Réussis Tous 4 Échoués 1 Réussis 2 /,
    );
    assert.match(text, /Customer Management answers Vérification rapide · 1 étape Vérification rapide 1 étape Réussi · \d\d:40 /);
    // A failure tells its step from a tablet, and on a phone what was expected and received; its group counts it.
    assert.match(
      text,
      /policy-management 2 tests 1 échoué 1 échec sur 2 Display the detail of a policy policies › policy-detail Fonctionnel · 2 étapes · policies Échec à l’étape 1 · attendu hidden, obtenu visible Fonctionnel 2 étapes Échec à l’étape 1 /,
    );
    assert.match(text, /Compare the edit form of a policy .* Instable · \d\d:41 /);
    assert.match(
      html,
      /<a class="row tests-row failed" href="#\/tests\?test=[^"]+policy-detail[^"]+"><span class="tests-mark failed" role="img" aria-label="Échoué">/,
    );
    assert.match(html, /<span class="tests-mark flaky" role="img" aria-label="Instable">/);
    assert.match(html, /<span class="tests-mark never" role="img" aria-label="Pas encore exécuté"><\/span>/);
    assert.equal(verdictOf({ ...TESTS[1]!, title: "Another title" }, VERDICTS), undefined);
  });

  it("opens the levels in a panel a phone chooses from, each with how many tests it holds, the one chosen marked", () => {
    const html = screen("#/tests?level=functional&panel=levels");
    assert.match(textOf(html), /Filtrer les tests .*Niveau Tous les niveaux 4 Vérification rapide 1 Fonctionnel 2/);
    assert.match(
      html,
      /<a class="row tests-level-row on" href="#\/tests\?level=functional" aria-current="page"><span class="tests-radio" aria-hidden="true"><\/span>/,
    );
    assert.doesNotMatch(screen("#/tests"), /tests-level-row/);
  });

  it("folds each application under its name, open when it holds a failure or comes first", () => {
    const html = screen("#/tests", { tests: TESTS }, VERDICTS);
    const groups = [...html.matchAll(/<details class="card tests-group"( open="")?>/g)].map((group) => group[1] !== undefined);
    assert.equal(groups[0], true);
    assert.ok(groups.slice(1).includes(false), "a group with no failure past the first is folded");
    assert.match(html, /<details class="card tests-group" open=""><summary class="tests-group-head">.*?policy-management/s);
  });

  it("narrows the tests to those that failed last, or to those that passed, flaky or not", () => {
    const failed = textOf(screen("#/tests?outcome=failed", { tests: TESTS }, VERDICTS));
    assert.match(failed, /Display the detail of a policy/);
    assert.doesNotMatch(failed, /Customer Management answers|Compare the edit form|A test by hand/);
    const passed = textOf(screen("#/tests?outcome=passed", { tests: TESTS }, VERDICTS));
    assert.match(passed, /Customer Management answers.*Compare the edit form/);
    assert.doesNotMatch(passed, /Display the detail of a policy|A test by hand/);
    assert.match(screen("#/tests?outcome=failed", { tests: TESTS }, VERDICTS), /<a class="chip on" href="#\/tests\?outcome=failed" aria-current="page">/);
    assert.match(textOf(screen("#/tests?outcome=other", { tests: TESTS }, VERDICTS)), /A test by hand/);
  });

  it("offers to run the files of the tests that failed again, only when some did and the page can", () => {
    const relaunch = { environments: [], pending: false };
    const offered = render(
      createElement(TestsScreen, {
        project: "p",
        route: parseRoute("#/tests"),
        state: { tests: TESTS },
        controls: CONTROLS,
        verdicts: VERDICTS,
        relaunch,
        onRelaunch: () => {},
      }),
    );
    // The run of the failures stands among the actions from a tablet, and under the filters on a phone.
    assert.equal(textOf(offered).match(/Rejouer l’échec/g)?.length, 2);
    assert.match(offered, /<div class="tests-relaunch-failures tests-wide">.*<\/h1>|<div class="actions">.*tests-relaunch-failures tests-wide/s);
    const none = render(
      createElement(TestsScreen, { project: "p", route: parseRoute("#/tests"), state: { tests: TESTS }, controls: CONTROLS, relaunch, onRelaunch: () => {} }),
    );
    assert.doesNotMatch(textOf(none), /Rejouer/);
    assert.doesNotMatch(textOf(screen("#/tests", { tests: TESTS }, VERDICTS)), /Rejouer/);
  });

  it("gives a level the console does not know as its tag says it", () => {
    assert.match(textOf(screen("#/tests", { tests: [{ ...TESTS[0]!, level: "exploratory" }] })), /exploratory/);
  });

  it("tells the tests of an API from those of the screens, and narrows the list to either, where it holds both", () => {
    const api = {
      ...TESTS[1]!,
      path: "apps/policy-management/tests/api/policies/policy-detail/read-policy.spec.ts",
      title: "Read a policy",
      kind: "api",
      tags: ["@kind-api"],
    };
    const both = { tests: [...TESTS, api] };
    const text = textOf(screen("#/tests", both));
    assert.match(text, /Tous les types 5 Web 4 API 1/);
    assert.match(text, /Read a policy policies › policy-detail Fonctionnel · 2 étapes · policies · API Fonctionnel API 2 étapes/);
    assert.deepEqual(textOf(screen("#/tests?type=api", both)).match(/Read a policy|Display the detail of a policy/g), ["Read a policy"]);
    assert.ok(linksOf(screen("#/tests?type=api&level=functional", both)).includes("#/tests?level=smoke&type=api"));
    assert.equal(testsHref({ type: "web", outcome: "failed" }), "#/tests?outcome=failed&type=web");
    // A phone chooses the type in the panel of the filters.
    assert.match(textOf(screen("#/tests?type=web&panel=levels", both)), /Type Tous les types 5 Web 4 API 1/);
    assert.match(screen("#/tests?type=web&panel=levels", both), /<a class="row tests-level-row on" href="#\/tests\?type=web" aria-current="page">/);
    // A list of a single type offers no choice of type.
    assert.doesNotMatch(textOf(screen("#/tests?panel=levels")), /Tous les types/);
  });

  it("says a failure the report tells nothing of, and an execution that tells no environment, in short", () => {
    const bare: readonly LastVerdict[] = [{ path: TESTS[1]!.path, title: TESTS[1]!.title, verdict: "failed", ranAt: "2026-11-27T19:42:00.000Z" }];
    const text = textOf(screen("#/tests", { tests: TESTS }, bare));
    assert.match(text, /^Tests 4 tests dans le dépôt · dernière exécution le 27 nov\. à \d\d:42 4 tests · joués le 27 nov\. à \d\d:42 Tous/);
    assert.match(text, /Display the detail of a policy policies › policy-detail Fonctionnel · 2 étapes · policies Échoué Fonctionnel 2 étapes Échoué /);
  });

  it("groups the tests by domain or by level, as the address says, each level in the order of the pyramid, a test with nothing to group it by last", () => {
    const groups = (hash: string) => [...screen(hash).matchAll(/<summary class="tests-group-head">.*?<b>(.*?)<\/b>/gs)].map((group) => group[1]);
    assert.deepEqual(groups("#/tests?group=domain"), ["policies", "Sans domaine"]);
    assert.deepEqual(groups("#/tests?group=level"), ["Vérification rapide", "Fonctionnel", "Sans niveau"]);
    assert.deepEqual(groups("#/tests?group=nothing"), groups("#/tests"));
    assert.match(screen("#/tests?group=level"), /<option value="level" selected="">Niveau<\/option>/);
    // A filter keeps how the tests are grouped.
    assert.ok(linksOf(screen("#/tests?group=domain")).includes("#/tests?level=smoke&group=domain"));
    assert.equal(testsHref({ group: "level", whole: "functional" }), "#/tests?group=level&whole=functional");
  });

  it("shows the first ten tests of a group, then the link that shows the others, and every one of the group the address names", () => {
    const many = Array.from({ length: 12 }, (_, at) => ({ ...TESTS[0]!, title: `Answers ${at + 1}`, path: `apps/customer-management/tests/a-${at}.spec.ts` }));
    const html = screen("#/tests", { tests: many });
    assert.equal([...html.matchAll(/class="row tests-row/g)].length, 10);
    assert.match(html, /<a class="tests-more" href="#\/tests\?whole=customer-management">Afficher les 2 autres<\/a>/);
    assert.equal([...screen("#/tests?whole=customer-management", { tests: many }).matchAll(/class="row tests-row/g)].length, 12);
    assert.match(textOf(screen("#/tests", { tests: many.slice(0, 11) })), /Afficher l’autre/);
  });

  it("offers to run every test again, the run of the failures first among the actions", () => {
    const relaunch = { environments: [], pending: false };
    const html = render(
      createElement(TestsScreen, {
        project: "p",
        route: parseRoute("#/tests"),
        state: { tests: TESTS },
        controls: CONTROLS,
        relaunchAll: relaunch,
        onRelaunchAll: () => {},
      }),
    );
    assert.match(
      html,
      /<button type="submit" class="btn iconed" title="Relance tous les tests du dépôt\." aria-label="Tout rejouer">.*<span class="relaunch-label">Tout rejouer<\/span>/s,
    );
    assert.doesNotMatch(
      textOf(
        render(
          createElement(TestsScreen, {
            project: "p",
            route: parseRoute("#/tests"),
            state: { tests: [] },
            controls: CONTROLS,
            relaunchAll: relaunch,
            onRelaunchAll: () => {},
          }),
        ),
      ),
      /Tout rejouer/,
    );
  });
});

describe("the panes of the screen of the tests", () => {
  it("tree the applications, the one chosen unfolded on its domains with their failures, then the views", () => {
    const html = screen("#/tests?app=policy-management&domain=policies", { tests: TESTS }, VERDICTS);
    assert.match(
      textOf(html),
      /Tous les tests 1 1 test échoué customer-management policy-management 1 1 test échoué policies 1 1 test échoué Vues Échoués 1 1 test échoué Réussis /,
    );
    assert.match(html, /<a class="tests-nav-entry nested" href="#\/tests\?app=policy-management&amp;domain=policies" aria-current="page">/);
    assert.match(html, /<a class="tests-nav-entry" href="#\/tests\?app=policy-management">/);
    // Within an application the list groups the tests by their domain, and keeps to that domain.
    assert.doesNotMatch(textOf(html), /Customer Management answers/);
    assert.match(textOf(html), /Grouper par Application Domaine Niveau .* policies 2 tests/);
    assert.match(screen("#/tests?app=policy-management&group=application"), /<option value="application" selected="">/);
    assert.match(screen("#/tests?outcome=passed"), /<a class="tests-nav-entry" href="#\/tests\?outcome=passed" aria-current="page">/);
    assert.match(screen("#/tests"), /<a class="tests-nav-entry" href="#\/tests" aria-current="page">/);
    // An application whose tests tell no domain unfolds on none.
    assert.doesNotMatch(screen("#/tests?app=customer-management"), /tests-nav-entry nested/);
  });

  it("previews the test chosen beside the list: what came of it, why it failed, its page, and what it checks, the step it failed at marked", () => {
    const failed = screen(`#/tests?test=${encodeURIComponent(TESTS[1]!.path)}`, { tests: TESTS }, VERDICTS);
    assert.match(failed, /<div class="tests-layout previewing">/);
    assert.match(failed, /<a class="row tests-row failed" href="[^"]+" aria-current="true">/);
    const preview = failed.slice(failed.indexOf('<aside class="tests-preview"'));
    assert.match(
      textOf(preview),
      /^Échoué Display the detail of a policy policy-management · Fonctionnel Échoué attendu hidden, obtenu visible Ouvrir la fiche Ce que vérifie le test 1 .* Échec à cette étape 2 /,
    );
    assert.match(preview, /<a class="btn ghost sm tests-preview-close" href="#\/tests" aria-label="Fermer le test">/);
    assert.match(preview, /<a class="btn primary" href="#\/tests\/view\?path=/);
    const passed = textOf(screen(`#/tests?test=${encodeURIComponent(TESTS[0]!.path)}`, { tests: TESTS }, VERDICTS));
    assert.match(passed, /Réussi Customer Management answers customer-management · Vérification rapide Ouvrir la fiche/);
    assert.match(
      textOf(screen(`#/tests?test=${encodeURIComponent(TESTS[3]!.path)}`)),
      /Pas encore exécuté A test by hand Ouvrir la fiche Ce que vérifie le test$/,
    );
    assert.doesNotMatch(screen("#/tests?test=nowhere.spec.ts"), /tests-preview|previewing/);
  });
});
