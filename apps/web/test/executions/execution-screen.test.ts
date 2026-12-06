import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ExecutionFailure, Execution, ExecutionResult, Session } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { EXECUTION_VIEWS, type ExecutionView } from "../../src/executions/execution-view.ts";
import { ExecutionScreen, failedPaths } from "../../src/executions/execution-screen.tsx";
import { linksOf, render, textOf } from "../render.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { DETAIL, EXECUTIONS } from "./executions-fixture.ts";

const [LATEST, PAST] = EXECUTIONS as [Execution, Execution];

/** The session that ran the latest execution. */
const SESSION = { id: LATEST.sessionId, request: "Test the policies", openedAt: "", lastEventAt: "", state: "completed" } as Session;

/** The screen of an execution in a state, with the sessions the console knows, as HTML. */
const screen = (state: PolledState<Execution>, sessions: readonly Session[] = [SESSION], id = LATEST.id, view: ExecutionView = "all"): string =>
  render(
    createElement(ExecutionScreen, {
      view,
      project: "lakeside-tests",
      id,
      sessions,
      state,
      relaunch: { environments: [], pending: false },
      onRelaunch: () => undefined,
    }),
  );

describe("the screen of an execution", () => {
  it("says it reads the execution until the instance read it, and why it could not", () => {
    assert.equal(
      textOf(screen({}, [], "e9")),
      "Exécutions lakeside-tests / Exécutions / e9 e9 Lecture de l’exécution Elle apparaît dès que l’instance a répondu.",
    );
    assert.match(textOf(screen({ unread: "L’instance ne garde plus cette exécution." })), /Lecture de l’exécution L’instance ne garde plus cette exécution\.$/);
  });

  it("says what came of its tests under its title, the session that ran it, where and at which version, its figures, then its tests in a table, the failures first with where and why", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const test = { path: DETAIL, title: "Display the detail of a policy", steps: [], tags: [], applications: ["policy-management"], domain: "contracts" };
    const html = render(
      createElement(ExecutionScreen, {
        view: "all",
        project: "lakeside-tests",
        id: LATEST.id,
        sessions: [SESSION],
        tests: [test],
        state: { value: LATEST },
        relaunch: { environments: [], pending: false },
        onRelaunch: () => undefined,
      }),
    );
    nameApplications([]);
    const text = textOf(html);
    assert.match(
      text,
      /^Exécutions lakeside-tests \/ Exécutions \/ (\d+ nov\.(?: 2026)? à \d\d:\d\d) Exécution du \1 Relancer l’échec 1 échec 5 tests 9 s Lancée par la session « Test the policies » commit 4f2a9c0 · premier passage de ces tests Voir la session Réussis 3 60 % · 1 instable Échoués 1 Ignorés 1 Corrigés 0 depuis le dernier passage Durée 9 s 5 tests À regarder 1 Tous 5 Nouveaux échecs 0 Corrigés 0 Instables 1 Résultat Depuis le dernier passage Test Application Durée /,
    );
    assert.match(
      text,
      /Application Durée Échoué Policies › Edit a policy Étape 3 · Save the policy Attendu "Saved", obtenu "Refused" 5 s Instable Policies › Filter the policies 1 s Réussi Display the detail of a policy Policy Management 2 s Réussi/,
    );
    assert.match(html, /<code class="exec-failure-why">Attendu &quot;Saved&quot;, obtenu &quot;Refused&quot;<\/code>/);
    assert.match(html, /<span class="oq-status oq-status-outcome oq-tone-ko">.*Échoué<\/span>/);
    const result = `#/executions/result?id=${LATEST.id}&path=${encodeURIComponent(DETAIL)}`;
    assert.deepEqual(linksOf(html), [
      "#/executions",
      "#/executions",
      `#/agent/sessions/${LATEST.sessionId}`,
      // The figures of the failures and of the fixes lead to the view of their tests, the one shown marked.
      `#/executions/view?id=${LATEST.id}&view=attention`,
      `#/executions/view?id=${LATEST.id}&view=fixed`,
      ...EXECUTION_VIEWS.map((view) => `#/executions/view?id=${LATEST.id}&view=${view}`),
      result,
      result,
      result,
      result,
      result,
    ]);
    assert.match(
      screen({ value: LATEST }, [SESSION], LATEST.id, "attention"),
      /<a class="oq-stat oq-stat-link" href="[^"]+view=attention" aria-current="true">/,
    );
    // A session the console did not list is named as a session of design all the same.
    assert.match(textOf(screen({ value: LATEST }, [])), /Lancée par une session de l’agent /);
  });

  it("says why a test failed in the first line of its error when its assertion does not say what it expected, and nothing when the failure is not known", () => {
    const failed = LATEST.results.find((result) => result.verdict === "failed")!;
    const told = (failure?: ExecutionFailure) => {
      const { failure: _kept, ...result } = failed;
      return textOf(screen({ value: { ...LATEST, results: [failure === undefined ? result : { ...result, failure }] } }));
    };
    assert.match(told({ message: "Test timeout of 30000ms exceeded." }), /Edit a policy Test timeout of 30000ms exceeded\. 5 s$/);
    assert.match(told({ step: { number: 2, title: "Open the policy" } }), /Edit a policy Étape 2 · Open the policy 5 s$/);
    assert.match(told(), /Edit a policy 5 s$/);
  });

  it("says an execution was launched by hand, by a schedule, or for a campaign, which it leads to", () => {
    assert.match(textOf(screen({ value: { ...PAST, origin: "manual" } })), /Lancée à la main, sans agent\./);
    assert.match(textOf(screen({ value: { ...PAST, origin: "schedule", scheduleId: "s1" } })), /Lancée par une planification, sans agent\./);
    const html = screen({ value: { ...PAST, origin: "campaign", campaignId: "c1" } });
    assert.match(html, /Lancée pour une campagne<\/span><\/span><a class="exec-origin-link" href="#\/campaigns\/view\?id=c1">Voir la campagne<\/a>/);
  });

  it("says what changed for each test since its last run, and how many of each, or nothing when nothing changed", () => {
    const [passed, failed] = LATEST.results as [ExecutionResult, ExecutionResult];
    const results = [
      { ...passed, previous: "failed" as const },
      { ...failed, previous: "passed" as const },
      { ...failed, previous: "flaky" as const },
      { ...failed, previous: "failed" as const },
    ];
    const text = textOf(screen({ value: { ...LATEST, results } }));
    assert.match(text, /Réussis 1 25 % Échoués 3 2 nouveaux Ignorés 0 Corrigés 1 /);
    assert.match(text, /Échoué Nouvel échec Policies › Edit a policy .*Échoué Déjà en échec Policies .*Réussi Corrigé Display the detail/);
    assert.doesNotMatch(text, /premier passage/);
  });

  it("says the environment it ran against, and offers it first to run its failures again, while it is declared", () => {
    const html = render(
      createElement(ExecutionScreen, {
        project: "lakeside-tests",
        id: LATEST.id,
        sessions: [],
        state: { value: { ...LATEST, environment: "staging" } },
        relaunch: { environments: ["local", "staging"], pending: false },
        onRelaunch: () => undefined,
      }),
    );
    assert.match(html, /<option value="staging" selected="">staging<\/option><option value="local">/);
    assert.match(textOf(html), /Environnement staging · commit 4f2a9c0 · premier passage de ces tests Voir la session/);
  });

  it("opens on the tests to look at, shows those of another view, and says a view holds none", () => {
    const told = (view?: ExecutionView, value: Execution = LATEST) =>
      textOf(
        render(
          createElement(ExecutionScreen, {
            ...(view === undefined ? {} : { view }),
            project: "lakeside-tests",
            id: LATEST.id,
            sessions: [],
            state: { value },
            relaunch: { environments: [], pending: false },
            onRelaunch: () => undefined,
          }),
        ),
      );
    assert.match(told(), / Application Durée Échoué Policies › Edit a policy/);
    assert.match(told("flaky"), / Application Durée Instable Policies › Filter the policies/);
    assert.match(told("fixed"), /Instables 1 Aucun test dans cette vue\./);
    const passed = { ...LATEST, results: LATEST.results.filter(({ verdict }) => verdict === "passed") };
    assert.match(told(undefined, passed), / Application Durée Réussi Display/);
  });

  it("narrows its tests to the words of a search, in their title, their path or their domain, or says none matches", () => {
    const test = { path: DETAIL, title: "Display the detail of a policy", steps: [], tags: [], applications: [], domain: "contracts" };
    const told = (search: string) =>
      render(
        createElement(ExecutionScreen, {
          search,
          tests: [test],
          view: "all",
          project: "lakeside-tests",
          id: LATEST.id,
          sessions: [],
          state: { value: LATEST },
          relaunch: { environments: [], pending: false },
          onRelaunch: () => undefined,
        }),
      );
    assert.match(textOf(told("CONTRACTS  display")), / Durée Réussi Display the detail of a policy 2 s$/);
    assert.ok(linksOf(told("print")).includes(`#/executions/view?id=${LATEST.id}&view=flaky&q=print`));
    assert.match(textOf(told("nowhere")), /Aucun test ne correspond à cette recherche\./);
  });

  it("runs the files of its failures again, each once, but not for a campaign nor without a failure", () => {
    const failed = LATEST.results.find((result) => result.verdict === "failed")!;
    const two = { ...LATEST, results: [failed, failed, ...LATEST.results] };
    assert.match(textOf(screen({ value: two })), /Relancer les 3 échecs/);
    assert.deepEqual(failedPaths(two), [DETAIL]);
    assert.deepEqual(failedPaths(undefined), []);
    for (const value of [{ ...LATEST, campaignId: "c1" }, PAST]) assert.doesNotMatch(textOf(screen({ value })), /Relancer/);
  });

  it("says a past run belongs to no session it keeps, and ran no test, and says nothing of a version it did not keep", () => {
    assert.match(
      textOf(screen({ value: PAST })),
      /Sans échec 0 test 0 s La session qui l’a lancée n’est plus gardée\. Réussis 0 Échoués 0 Ignorés 0 Corrigés 0 depuis le dernier passage Durée 0 s 0 test Aucun test n’a tourné dans cette exécution\.$/,
    );
  });
});
