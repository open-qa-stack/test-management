import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { CampaignOverview, LastVerdict, LaunchState, RepositoryTest, TestLaunch } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { LaunchScreen, type LauncherProps } from "../../src/executions/launch-screen.tsx";
import { isLaunchScope, launchedPaths, launchedTests, launchEnvironmentsOf, testsOfScope } from "../../src/executions/launch-selection.ts";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { DETAIL } from "./executions-fixture.ts";

/** A launch that runs, whose runner has not listed its tests yet. */
const LAUNCH: TestLaunch = { startedAt: "2026-11-19T10:00:00.000Z", environment: "staging", paths: [DETAIL] };

/** Three tests of the repository: two through the policies, one through the shop and the policies. */
const TESTS: readonly RepositoryTest[] = [
  { path: DETAIL, title: "Display a policy", steps: [], tags: [], applications: ["policies"] },
  { path: DETAIL, title: "Edit a policy", steps: [], tags: [], applications: ["policies"] },
  { path: "apps/shop/order.spec.ts", title: "Order a policy", steps: [], tags: [], applications: ["shop", "policies"] },
];

/** What came of them last: one failed, one passed, one never ran. */
const VERDICTS: readonly LastVerdict[] = [
  { path: DETAIL, title: "Display a policy", verdict: "failed", ranAt: "2026-11-19T09:00:00.000Z" },
  { path: DETAIL, title: "Edit a policy", verdict: "passed", ranAt: "2026-11-19T09:00:00.000Z" },
];

/** The form, with what it says recorded. */
function launcherOf(changes: Partial<LauncherProps> = {}): { launcher: LauncherProps; told: unknown[] } {
  const told: unknown[] = [];
  return {
    told,
    launcher: {
      tests: { value: TESTS },
      verdicts: VERDICTS,
      environments: [
        { name: "local", applications: ["policies", "shop"] },
        { name: "staging", applications: ["shop"] },
      ],
      scope: "all",
      environment: undefined,
      unticked: new Set(),
      asked: { pending: false },
      onEnvironment: (name) => told.push(["environment", name]),
      onApplication: (id, ticked) => told.push(["application", id, ticked]),
      onLaunch: (paths, environment) => told.push(["launch", paths, environment]),
      ...changes,
    },
  };
}

/** The screen, as HTML. */
const screen = (state: PolledState<LaunchState>, launcher?: LauncherProps): string =>
  render(
    createElement(LaunchScreen, {
      project: "lakeside-tests",
      state,
      campaigns: [{ id: "c1", name: "Recette 4.2" } as CampaignOverview],
      ...(launcher === undefined ? {} : { launcher }),
    }),
  );

describe("the launch of tests", () => {
  it("chooses the tests among views of the repository, then by their applications, and where they run, sums it up and launches them", () => {
    const text = textOf(screen({ value: {} }, launcherOf().launcher));
    assert.match(
      text,
      /^Exécutions lakeside-tests \/ Exécutions \/ Lancer une exécution Lancer une exécution Les tests du dépôt, joués tels quels sur un environnement\. Quels tests Tous, ceux d’une vue, ou une sélection Tous 3 En échec 1 Jamais exécutés 1 policies 3 tests shop 1 test Où L’environnement des applications local 2 applications staging shop seulement Récapitulatif 3 tests sur local Sans agent : les tests sont joués tels qu’ils sont dans le dépôt\. Lancer les 3 tests Aucune exécution en cours /,
    );
    assert.deepEqual(linksOf(screen({ value: {} }, launcherOf().launcher)).slice(2, 5), [
      "#/executions/running",
      "#/executions/running?scope=failing",
      "#/executions/running?scope=never_run",
    ]);
    // A view keeps its tests; an application left out drops those that go through it alone.
    assert.match(textOf(screen({ value: {} }, launcherOf({ scope: "failing" }).launcher)), / Récapitulatif 1 test sur local /);
    assert.match(textOf(screen({ value: {} }, launcherOf({ unticked: new Set(["policies"]), environment: "staging" }).launcher)), / 1 test sur staging /);
    assert.match(textOf(screen({ value: {} }, launcherOf({ unticked: new Set(["policies", "shop"]) }).launcher)), / 0 test sur local /);
    assert.match(screen({ value: {} }, launcherOf({ unticked: new Set(["policies", "shop"]) }).launcher), /disabled="">.*Aucun test à lancer/);
    assert.match(textOf(screen({ value: {} }, launcherOf({ scope: "failing", tests: { value: [] } }).launcher)), / Aucun test dans cette vue\. /);
    const { launcher, told } = launcherOf();
    const node = createElement(LaunchScreen, { project: "p", state: { value: {} }, campaigns: [], launcher });
    for (const box of elementsOf(node, "input").filter((input) => input["type"] === "checkbox"))
      (box["onChange"] as (event: unknown) => void)({ currentTarget: { checked: false } });
    (elementsOf(node, "fieldset")[0]!["onChange"] as (event: unknown) => void)({ target: { value: "staging" } });
    for (const button of elementsOf(node, "button")) (button["onClick"] as () => void)();
    assert.deepEqual(told, [
      ["application", "policies", false],
      ["application", "shop", false],
      ["environment", "staging"],
      ["launch", [DETAIL, "apps/shop/order.spec.ts"], "local"],
    ]);
  });

  it("says the launch is sent, why it was refused, and reads the tests until the instance answered", () => {
    assert.match(textOf(screen({ value: {} }, launcherOf({ asked: { pending: true } }).launcher)), / Envoi… /);
    assert.match(textOf(screen({ value: {} }, launcherOf({ asked: { pending: false, refusal: "Busy." } }).launcher)), / Lancer les 3 tests Busy\. /);
    assert.match(
      textOf(screen({ value: {} }, launcherOf({ tests: {} }).launcher)),
      / Lecture des tests du dépôt Ils apparaissent dès que l’instance a répondu\. /,
    );
    assert.doesNotMatch(screen({ value: {} }, launcherOf({ environments: [] }).launcher), /Où/);
    assert.match(textOf(screen({ value: { running: LAUNCH } }, launcherOf().launcher)), / Lancer les 3 tests Exécution en cours /);
    assert.match(screen({ value: { running: LAUNCH } }, launcherOf().launcher), /disabled=""/);
  });

  it("says it reads the launches until the instance answered, and why it could not", () => {
    assert.match(
      textOf(screen({})),
      /Lancer une exécution Les tests du dépôt, joués tels quels sur un environnement\. Lecture de l’exécution Elle apparaît dès que l’instance a répondu\.$/,
    );
    assert.match(textOf(screen({ unread: "L’instance ne répond pas." })), /L’instance ne répond pas\.$/);
  });

  it("says the tests of the launch that runs are prepared, then how far it went and what came of each test it finished, the failures first", () => {
    assert.match(textOf(screen({ value: { running: LAUNCH } })), /Exécution en cours depuis \d\d:\d\d · Préparation des tests… Lancement manuel · staging$/);
    const finished = [
      { path: DETAIL, title: "Display a policy", verdict: "passed" as const },
      { path: DETAIL, title: "Edit a policy", verdict: "failed" as const },
    ];
    const html = screen({ value: { running: { ...LAUNCH, campaign: "c1", progress: { total: 5, finished } } } });
    assert.match(
      textOf(html),
      /Exécution en cours depuis \d\d:\d\d · 2 \/ 5 tests 1 échoué 1 réussi Campagne · Recette 4\.2 · staging Tests terminés 2 tests Échoué Edit a policy Réussi Display a policy$/,
    );
    assert.match(html, /aria-valuenow="40"/);
    const card = `#/tests/view?path=${encodeURIComponent(DETAIL)}`;
    assert.deepEqual(linksOf(html).slice(-3), ["#/campaigns/view?id=c1", card, card]);
  });

  it("says none runs, and leads to the execution the last one kept, or says why it kept none", () => {
    const ended = { ...LAUNCH, endedAt: "2026-11-19T10:01:00.000Z" };
    assert.match(textOf(screen({ value: {} })), /Aucune exécution en cours Elle apparaît ici dès que des tests sont lancés\.$/);
    assert.match(textOf(screen({ value: { last: { ...ended, failure: "No report." } } })), /Aucune exécution en cours No report\.$/);
    assert.equal(linksOf(screen({ value: { last: { ...ended, execution: "e1" } } })).at(-1), "#/executions/view?id=e1");
  });
});

describe("the tests of a launch", () => {
  it("are the scope a word of the address names, and the files they come from once each", () => {
    assert.ok(isLaunchScope("failing") && !isLaunchScope("all tests") && !isLaunchScope(undefined));
    assert.deepEqual(
      testsOfScope(TESTS, VERDICTS, "never_run").map(({ title }) => title),
      ["Order a policy"],
    );
    assert.deepEqual(launchedPaths(launchedTests(TESTS, new Set(["policies"]))), ["apps/shop/order.spec.ts"]);
    assert.deepEqual(launchedTests([{ ...TESTS[0]!, applications: [] }], new Set(["policies"])).length, 1);
  });

  it("run on the environments the configuration declares, each with the applications declared on it", () => {
    const revision = {
      document: {
        applications: [
          { id: "policies", environments: [{ name: "local" }] },
          { id: "shop", environments: [{ name: "local" }, { name: "staging" }] },
        ],
      },
    };
    assert.deepEqual(launchEnvironmentsOf({ revision } as never), [
      { name: "local", applications: ["policies", "shop"] },
      { name: "staging", applications: ["shop"] },
    ]);
    assert.deepEqual(launchEnvironmentsOf({}), []);
  });
});
