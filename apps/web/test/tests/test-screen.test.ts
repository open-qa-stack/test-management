import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { RepositoryTest, TestExecution, TestVersion } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { HISTORY_SIZE, TestScreen } from "../../src/tests/test-screen.tsx";
import { at, linksOf, render, textOf } from "../render.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { testHref } from "../../src/tests/tests-paths.ts";
import { DETAIL, HANDMADE, SCREEN, SMOKE, SOURCE, TESTS } from "./tests-fixture.ts";

/** What came of the test of the policies in an execution, at an hour of the morning. */
const ran = (id: string, hour: number, verdict: TestExecution["result"]["verdict"], more: Partial<TestExecution> = {}): TestExecution => ({
  id,
  origin: "design",
  ranAt: `2026-11-19T${String(hour).padStart(2, "0")}:00:00.000Z`,
  result: { path: DETAIL.path, title: DETAIL.title, project: "policy-management", verdict, durationMs: 2140 },
  ...more,
});

/** Its executions, the latest first: a failure at a version not committed, then a flaky success at a version, then a success of another of its tests. */
const EXECUTIONS: readonly TestExecution[] = [
  {
    ...ran("e3", 11, "failed", { commit: "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2" }),
    result: { ...ran("e3", 11, "failed").result, version: 3, committed: false },
  },
  { ...ran("e2", 10, "flaky", { commit: "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2" }), result: { ...ran("e2", 10, "flaky").result, version: 2 } },
  { ...ran("e1", 9, "passed"), result: { ...ran("e1", 9, "passed").result, title: "Policies › Edit a policy" } },
];

/** A version of the test of the policies, first run at an hour of the morning. */
const version = (number: number, hour: number, more: Partial<TestVersion> = {}): TestVersion => ({
  path: DETAIL.path,
  title: DETAIL.title,
  number,
  digest: `d${number}`,
  since: `2026-11-19T${String(hour).padStart(2, "0")}:00:00.000Z`,
  executions: 1,
  ...more,
});

/** The card of a test of a path, in the states given, as HTML. */
const screen = (
  executions: PolledState<readonly TestExecution[]>,
  tests: PolledState<readonly RepositoryTest[]> = { value: TESTS },
  path = DETAIL.path,
  versions: PolledState<readonly TestVersion[]> = {},
  { source = {}, hash = "#/tests/view" }: { readonly source?: PolledState<string>; readonly hash?: string } = {},
): string =>
  render(
    createElement(TestScreen, {
      project: "lakeside-tests",
      path,
      route: at(hash),
      tests,
      executions,
      versions,
      source,
      saving: { pending: false },
      onChange: () => undefined,
    }),
  );

describe("the card of a test", () => {
  it("says the environment each execution ran against, when it is kept", () => {
    const text = textOf(screen({ value: [{ ...ran("e9", 11, "passed"), environment: "staging" }, ran("e8", 10, "passed")] }));
    assert.match(text, /Session de l’agent · staging · 2 s Voir le passage .*Session de l’agent · 2 s Voir le passage/);
  });

  it("says it reads the test until the instance told both the tests and its executions, and why it could not", () => {
    assert.equal(
      textOf(screen({}, {})),
      `Tests lakeside-tests / Tests / ${DETAIL.path} ${DETAIL.path} Lecture du test Il apparaît dès que l’instance a répondu.`,
    );
    assert.match(textOf(screen({}, { unread: "L’instance ne répond pas." })), /Lecture du test L’instance ne répond pas\.$/);
    assert.match(textOf(screen({ unread: "Down." })), /Lecture du test Down\.$/);
  });

  it("says what the test is, by its tags and its steps as written, and that it never ran, its file, its tags and its code under its technical details", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const html = screen({ value: [] });
    nameApplications([]);
    assert.match(
      textOf(html),
      /^policies lakeside-tests \/ Tests \/ Policy Management \/ policies \/ Display the detail of a policy Display the detail of a policy Pas encore exécuté Fonctionnel Web Pas encore exécuté Ses exécutions apparaissent ici dès qu’une session de l’agent, ou une exécution, l’a joué\. Ce que vérifie le test 2 étapes 1 Open the policy of the customer 2 Read its amounts Détails Application Policy Management Dossier policies Fonctionnalité policy-detail Niveau Fonctionnel Type Web Détails techniques code, étiquettes, fichier apps\/policy-management\/\S+\.spec\.ts @level-functional .* Lecture du fichier…$/,
    );
    // The crumbs lead to the list of the tests narrowed to its application, then to its folder.
    assert.match(
      html,
      /<a href="#\/tests\?app=policy-management">Policy Management<\/a>.*<a href="#\/tests\?app=policy-management&amp;domain=policies">policies<\/a>/,
    );
    assert.match(html, /<span class="oq-swatch oq-swatch-category-\d" aria-hidden="true"><\/span>Policy Management/);
    assert.match(html, /<details class="oq-disclosure"><summary class="oq-disclosure-summary">/);
    assert.match(textOf(screen({ value: [] }, { value: TESTS }, HANDMADE.path)), /Ce que vérifie le test 0 étape Le fichier ne déclare aucune étape\. Détails/);
  });

  it("says a test skipped last as not run, and names every application a test crosses", () => {
    const crossing = { ...DETAIL, applications: ["policy-management", "customer-management"] };
    const html = screen({ value: [ran("e4", 12, "skipped")] }, { value: [crossing] });
    assert.match(html, /<span class="oq-outcome-icon oq-outcome-icon-not-run"[^>]*>.*?<\/span>Ignoré<\/span>/);
    assert.match(textOf(html), / Applications policy-management customer-management /);
  });

  it("opens on its last failure, then lists its executions, each leading to what came of it there", () => {
    const html = screen({ value: EXECUTIONS });
    const text = textOf(html);
    assert.match(
      text,
      / Échoué Fonctionnel Web Échoué \d+ nov\.(?: 2026)? à \d\d:\d\d · 2 s · Session de l’agent · v3 · Voir le dernier résultat Que faire \? /,
    );
    assert.match(html, /<a class="test-title-edit" href="#\/tests\/view\?panel=title" aria-label="Modifier le titre" title="Modifier le titre">/);
    assert.match(
      text,
      /Exécutions 3 exécutions, la plus récente d’abord Échoué \d+ nov\.(?: 2026)? à \d\d:\d\d Session de l’agent · v3 · Version de travail · 2 s Voir le passage Instable \d+ nov\.(?: 2026)? à \d\d:\d\d Session de l’agent · v2 · 2 s Voir le passage Réussi \d+ nov\.(?: 2026)? à \d\d:\d\d Policies › Edit a policy · Session de l’agent · 2 s Voir le passage Détails /,
    );
    // The commit a version ran at is told to the reader who looks for it, never shown.
    assert.match(html, /<span title="4f2a9c0">v2<\/span>/);
    const uncommitted = { ...ran("e4", 8, "passed"), result: { ...ran("e4", 8, "passed").result, version: 1 } };
    assert.match(screen({ value: [uncommitted] }), /<span>v1<\/span>/, "a version run at no commit names none");
    assert.doesNotMatch(text, /4f2a9c0/);
    // The dots tell the latest executions, the oldest on the left, once the last did not fail.
    assert.match(
      screen({ value: EXECUTIONS.slice(1) }),
      /<span class="test-dots" role="img" aria-label="Les dernières exécutions, la plus ancienne à gauche"><span class="test-dot passed" title="Réussi"><\/span><span class="test-dot flaky" title="Instable"><\/span><\/span>/,
    );
    assert.match(
      textOf(screen({ value: EXECUTIONS.slice(1) })),
      / Instable Fonctionnel Web Dernière exécution le \d+ nov\.(?: 2026)? à \d\d:\d\d 2 réussites sur les 2 dernières exécutions Voir le dernier résultat Ce que vérifie /,
    );
    const result = (id: string) => `#/executions/result?id=${id}&path=${encodeURIComponent(DETAIL.path)}`;
    const panel = (name: string) => `#/tests/view?panel=${encodeURIComponent(name)}`;
    const links = linksOf(html);
    assert.match(links[6]!, /^#\/agent\?request=/, "a test that failed leads to the agent");
    // A phone leads back to the folder of the test first.
    assert.deepEqual(links.toSpliced(6, 1), [
      "#/tests?app=policy-management&domain=policies",
      "#/tests",
      "#/tests?app=policy-management",
      "#/tests?app=policy-management&domain=policies",
      panel("title"),
      result("e3"),
      panel("report"),
      panel("step:1"),
      panel("step:2"),
      result("e3"),
      result("e2"),
      result("e1"),
    ]);
    assert.doesNotMatch(textOf(screen({ value: EXECUTIONS.slice(0, 1) })), /dernières exécutions/, "one execution says no rate");
  });

  it("marks the step its last run failed at, with what was expected and received and the error it met, and none once it passed", () => {
    const failure = { step: { number: 2, title: "Read its amounts" }, expected: '"1500 CHF"', received: '"250 CHF"', message: "Error: amounts differ" };
    const failed = { ...EXECUTIONS[0]!, result: { ...EXECUTIONS[0]!.result, failure } };
    const html = screen({ value: [failed] });
    assert.match(textOf(html), /^.* Error: amounts differ Échoué à l’étape 2 sur 2 · \d+ nov\./);
    assert.match(textOf(html), /2 Read its amounts Attendu : "1500 CHF", obtenu : "250 CHF" Non conforme : Error: amounts differ Exécutions/);
    assert.match(html, /<li class="oq-step oq-step-failed">/);
    assert.match(textOf(screen({ value: [{ ...failed, result: { ...failed.result, failure: { step: failure.step } } }] })), /2 Read its amounts Exécutions/);
    assert.doesNotMatch(screen({ value: EXECUTIONS.slice(1) }), /oq-step-failed/);
  });

  it("goes from a test that failed last to the one before and the one after, in the order of the list", () => {
    const failing = [SCREEN, DETAIL, SMOKE].map((test) => ({
      path: test.path,
      title: test.title,
      verdict: "failed" as const,
      ranAt: "2026-11-19T10:00:00.000Z",
    }));
    const card = (path: string, verdicts = failing): string =>
      render(
        createElement(TestScreen, {
          project: "p",
          path,
          route: at("#/tests/view"),
          tests: { value: TESTS },
          executions: { value: [] },
          verdicts,
          versions: {},
          source: {},
          saving: { pending: false },
          onChange: () => undefined,
        }),
      );
    const order = TESTS.filter((test) => failing.some((verdict) => verdict.path === test.path)).map((test) => test.path);
    const middle = card(order[1]!);
    assert.match(textOf(middle), new RegExp(`Échec 2 sur ${order.length}`));
    assert.ok(linksOf(middle).includes(testHref(order[0]!)) && linksOf(middle).includes(testHref(order[2]!)));
    assert.match(middle, /<a class="btn sm" href="[^"]+" aria-label="Échec précédent">/);
    const first = card(order[0]!);
    assert.match(first, /<span class="btn sm" aria-disabled="true">/);
    assert.match(card(order.at(-1)!), /<span class="btn sm test-failures-next" aria-disabled="true">/);
    assert.doesNotMatch(card(HANDMADE.path), /test-failures/);
  });

  it("reports a defect of a test that failed in a panel, written from its failure, and says where the reporting stands", () => {
    const failed: TestExecution = {
      ...EXECUTIONS[0]!,
      result: {
        ...EXECUTIONS[0]!.result,
        failure: { step: { number: 2, title: "Open the policy" }, message: "Expected Paid", expected: "Paid", received: "Due" },
      },
    };
    const hash = "#/tests/view?panel=report";
    const html = screen({ value: [failed] }, { value: TESTS }, DETAIL.path, {}, { hash });
    assert.match(
      textOf(html),
      / Signaler l’anomalie Depuis le test, à son dernier échec\. Display the detail of a policy À son dernier échec · exécution du 19 nov\.(?: 2026)? à 11:00 Titre Sévérité proposée S1 bloquante S2 majeure S3 mineure S4 cosmétique À confirmer lors du tri\. Description /,
    );
    assert.match(
      html,
      /<input class="oq-input" type="text" required="" maxLength="200" id="[^"]+" name="title" value="Display the detail of a policy échoue à l’étape 2"\/>/,
    );
    assert.match(
      html,
      /<textarea class="oq-input oq-textarea" rows="8" maxLength="10000" id="[^"]+" name="description">Étape en échec : 2\. Open the policy\nErreur : Expected Paid\nAttendu : Paid\nObtenu : Due\nExécution e3 du [^<]+<\/textarea>/,
    );
    assert.match(html, /<input type="hidden" name="execution" value="e3"\/>/);
    assert.match(html, /<label class="oq-radio-card oq-radio-card-compact"><input type="radio" name="severity" checked="" value="S2"\/>/);
    // Without what submits it, or while it is under way, the panel waits; a refusal says why.
    assert.match(html, /<button class="oq-button oq-button-primary" type="submit" form="defect-report" disabled="">/);
    const refused = render(
      createElement(TestScreen, {
        project: "lakeside-tests",
        path: DETAIL.path,
        route: at(hash),
        tests: { value: TESTS },
        executions: { value: EXECUTIONS },
        versions: {},
        source: {},
        saving: { pending: false },
        onChange: () => undefined,
        reporting: { pending: false, refusal: "Donnez un titre à l’anomalie." },
        onReport: () => undefined,
      }),
    );
    assert.match(textOf(refused), / Donnez un titre à l’anomalie\. L’anomalie est gardée par l’instance/);
    assert.match(refused, /value="Display the detail of a policy échoue"/, "a failure at no step names none");
    assert.match(refused, /<button class="oq-button oq-button-primary" type="submit" form="defect-report">/);
    // A test that did not fail last has no defect to report.
    assert.doesNotMatch(textOf(screen({ value: EXECUTIONS.slice(1) }, { value: TESTS }, DETAIL.path, {}, { hash })), /Signaler l’anomalie/);
  });

  it(`counts no more than the latest ${HISTORY_SIZE} executions`, () => {
    const many = Array.from({ length: HISTORY_SIZE + 2 }, (_, rank) => ran(`e${rank}`, rank, "passed"));
    assert.match(textOf(screen({ value: many })), new RegExp(`${HISTORY_SIZE} réussites sur les ${HISTORY_SIZE} dernières exécutions`));
  });

  it("says a test no longer in the repository is gone, and still lists its executions", () => {
    const text = textOf(screen({ value: EXECUTIONS }, { value: [] }));
    assert.match(
      text,
      /Ce test n’est plus dans le dépôt Son fichier a été renommé ou supprimé ; ses exécutions passées restent listées ici\. Exécutions 3 exécutions/,
    );
    assert.doesNotMatch(text, /Ce que vérifie|Modifier|Signaler|Lecture du fichier/);
  });

  it("lists its versions, the latest first, each with the commit it was first run committed at, or none", () => {
    const versions = [
      version(3, 11),
      version(2, 10, { commit: "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2", executions: 2 }),
      version(1, 9, { title: "Policies › Edit a policy" }),
    ];
    const html = screen({ value: EXECUTIONS }, { value: TESTS }, DETAIL.path, { value: versions });
    assert.match(
      textOf(html),
      /Versions 3 versions, la plus récente d’abord Version 3 Depuis le \d+ nov\.(?: 2026)? à \d\d:\d\d · 1 exécution Version de travail Version 2 Depuis le \d+ nov\.(?: 2026)? à \d\d:\d\d · 2 exécutions Version 1 Policies › Edit a policy Depuis le \d+ nov\.(?: 2026)? à \d\d:\d\d · 1 exécution Version de travail Détails/,
    );
    assert.match(html, /<span title="4f2a9c0">Version 2<\/span>/);
    assert.match(html, /<span title="Jouée avant d’être enregistrée dans le dépôt de tests, comme pendant une conception\.">/);
    assert.doesNotMatch(textOf(screen({ value: EXECUTIONS }, { value: TESTS }, DETAIL.path, { value: [] })), /Versions/);
  });

  it("shows the code of its file under its technical details once the instance read it, or why it could not", () => {
    const shown = screen({ value: [] }, { value: TESTS }, DETAIL.path, {}, { source: { value: SOURCE } });
    assert.match(shown, /<div class="oq-disclosure-body">.*<pre class="test-code-lines code mono">/);
    assert.match(textOf(shown), /await test\.step\("2\. Read its amounts", async \(\) => \{/);
    assert.match(textOf(screen({ value: [] }, { value: TESTS }, DETAIL.path, {}, { source: { unread: "Down." } })), /@data-read Down\.$/);
  });

  it("opens the panel the route names, over the card", () => {
    const titled = screen({ value: [] }, { value: TESTS }, DETAIL.path, {}, { hash: "#/tests/view?panel=title" });
    assert.match(
      textOf(titled),
      /Lecture du fichier… Titre du test Titre Ce que le test vérifie, en une phrase\. .* Display the detail of a policy .* Annuler Enregistrer$/,
    );
    assert.doesNotMatch(screen({ value: [] }), /<dialog/);
  });

  it("tells under each step of a test of an API the calls it makes, by their method and their path", () => {
    const api = { ...DETAIL, kind: "api", requests: [["POST customers"], ["GET customers/${body1.id}", "DELETE customers/${body1.id}"]] };
    const html = screen({ value: [] }, { value: [api] }, DETAIL.path);
    assert.match(
      textOf(html),
      /1 Open the policy of the customer POST customers 2 Read its amounts GET customers\/\$\{body1\.id\} DELETE customers\/\$\{body1\.id\}/,
    );
    assert.match(html, /<span class="tests-step-call">POST customers<\/span>/);
  });
});
