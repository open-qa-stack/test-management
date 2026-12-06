import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ResultReading, TestReading } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { nameApplications } from "../../src/applications/application-names.ts";
import { ResultScreen, stepBeside, type RecordControls } from "../../src/executions/result-screen.tsx";
import { linksOf, render, textOf } from "../render.ts";
import { DETAIL, READING } from "../tests/tests-fixture.ts";

/** The reading of the test in the execution, dated by it. */
const RAN = { ...READING, ranAt: "2026-11-19T00:29:03.488Z" };

/** The screen of what came of the test of the policies in the execution `e1`, in a state, at the step asked, as HTML. */
const screen = (state: PolledState<TestReading>, step?: number, more: { reading?: ResultReading; recorder?: RecordControls } = {}): string =>
  render(createElement(ResultScreen, { project: "lakeside-tests", id: "e1", path: DETAIL.path, state, ...(step === undefined ? {} : { step }), ...more }));

describe("the screen of what came of a test in an execution", () => {
  it("says it reads the test until the instance read it, and why it could not, under the way to the card of the test", () => {
    assert.equal(
      textOf(screen({})),
      `e1 lakeside-tests / Exécutions / e1 / ${DETAIL.path} ${DETAIL.path} Fiche du test Lecture du test Il apparaît dès que l’instance a répondu.`,
    );
    assert.match(textOf(screen({ unread: "L’instance ne répond pas." })), /Lecture du test L’instance ne répond pas\.$/);
    assert.deepEqual(linksOf(screen({})), [
      "#/executions/view?id=e1",
      "#/executions",
      "#/executions/view?id=e1",
      `#/tests/view?path=${encodeURIComponent(DETAIL.path)}`,
    ]);
  });

  it("says the detail of the execution is gone, when its report is", () => {
    assert.match(
      textOf(screen({ value: { path: DETAIL.path } })),
      /Le détail de cette exécution n’est plus disponible Son rapport a été supprimé, ou ne contient pas ce test\.$/,
    );
  });

  it("says how the test ended under its title, then what happened, where it failed and what it expected and found, its steps, its details, and the page at the step that failed", () => {
    const html = screen({ value: RAN });
    const text = textOf(html);
    assert.match(
      text,
      /^\d+ nov\.(?: 2026)? à \d\d:\d\d lakeside-tests \/ Exécutions \/ \d+ nov\.(?: 2026)? à \d\d:\d\d \/ Display the detail of a policy Display the detail of a policy Fiche du test Échoué Ce qui s’est passé Échoue à l’étape 2 sur 2\. Attendu "1500 CHF" Obtenu "250 CHF" Signaler une anomalie Étapes 2 étapes /,
    );
    assert.match(html, /<b class="result-happened-title oq-text-ko">Échoue à l’étape 2 sur 2\.<\/b>/);
    assert.match(html, /<div class="run-compare-part ko"><dt>Obtenu<\/dt><dd class="mono">&quot;250 CHF&quot;<\/dd><\/div>/);
    assert.ok(linksOf(html).includes(`#/tests/view?path=${encodeURIComponent(DETAIL.path)}&panel=report`));
    assert.match(
      text,
      /Étapes 2 étapes 1\. Open the policy of the customer Fill the search Réussi · 224 ms 2\. Read its amounts Échoué · 5,0 s · attendu "1500 CHF", obtenu "250 CHF" Détails techniques erreur Playwright, journal, fichiers /,
    );
    assert.match(html, /<span class="test-step-facts ko">Échoué · /);
    // The step that failed is shown beside: the run kept no capture of it.
    assert.match(text, /trace\.zip Écran à l’étape 2 Aucune capture pour cette étape\.$/);
    assert.match(
      html,
      /<a class="test-step failed on" href="#\/executions\/result\?id=e1&amp;path=apps%2Fpolicy-management%2F[^"]*&amp;step=2" aria-current="step">/,
    );
    assert.match(
      text,
      /Détails techniques erreur Playwright, journal, fichiers Error: expect\(locator\)\.toHaveText\(\) at policy-detail-nominal\.spec\.ts:9 opened apps\/policy-management\/tests\/policies\/policy-detail\/policy-detail-nominal\.spec\.ts \/work\/\.oqas\/test-results\/trace\.zip /,
    );
  });

  it("names the level and the applications of the test the repository tells, the way of the test when it goes through several, and runs it again", () => {
    nameApplications([{ id: "policy-management", name: "Policy Management" }]);
    const test = {
      path: DETAIL.path,
      title: "Display the detail of a policy",
      steps: [],
      tags: [],
      applications: ["policy-management", "customer-self-service"],
      level: "e2e",
    };
    const html = render(
      createElement(ResultScreen, {
        project: "lakeside-tests",
        id: "e1",
        path: DETAIL.path,
        state: { value: RAN },
        tests: [test],
        relaunch: { environments: [], pending: false },
        onRelaunch: () => undefined,
      }),
    );
    nameApplications([]);
    assert.match(textOf(html), /Display the detail of a policy Fiche du test Rejouer Échoué \S.* Policy Management customer-self-service Ce qui s’est passé /);
    assert.match(html, /<span class="oq-tag">/);
    assert.match(textOf(html), / Le parcours 2 étapes · 2 applications 1\. Open/);
  });

  it("goes from the step shown to the one before or after, and no further than the first and the last", () => {
    const view = READING.view!;
    assert.deepEqual([stepBeside(view, undefined, -1), stepBeside(view, undefined, 1)], [1, undefined]);
    assert.deepEqual([stepBeside(view, 1, -1), stepBeside(view, 1, 1)], [undefined, 2]);
    assert.equal(stepBeside({ ...view, steps: [], failedStep: 1 }, undefined, 1), undefined);
  });

  it("embeds the trace of the test beside what happened, to open over the whole window or in a tab, only when its run kept one", () => {
    const trace = "#/executions/trace?id=e1&path=apps%2Fpolicy-management%2F";
    const html = screen({ value: { ...RAN, traced: true } });
    assert.match(
      textOf(html),
      /trace\.zip Trace Playwright Actions, captures, réseau et console du passage Ouvrir en grand Ouvrir en grand dans un nouvel onglet Écran à l’étape 2/,
    );
    assert.match(
      html,
      /<iframe class="result-trace-frame" src="\/trace-viewer\/index\.html\?trace=[^"]+" title="Trace de « Display the detail of a policy »" loading="lazy"><\/iframe>/,
    );
    assert.match(html, /<a class="oq-icon-button oq-icon-button-framed" href="\/trace-viewer\/index\.html\?trace=[^"]+" aria-label="Ouvrir dans un onglet"/);
    assert.ok(linksOf(screen({ value: { ...RAN, traced: true } })).some((link) => link.startsWith(trace)));
    assert.ok(!linksOf(screen({ value: { ...RAN, traced: false } })).some((link) => link.startsWith(trace)));
  });

  it("says what the analyst read of the failure on a card of its own, as coming from an agent", () => {
    const reading: ResultReading = {
      qualification: "probable_regression",
      confidence: 0.8,
      sources: [{ kind: "code", reference: "line 9" }],
      text: "The amount lost its fees.",
    };
    assert.match(
      textOf(screen({ value: RAN }, undefined, { reading })),
      /Signaler une anomalie Analyse de l’agent Régression probable · confiance 0,80 The amount lost its fees\. Code line 9 Étapes/,
    );
    assert.match(screen({ value: RAN }, undefined, { reading }), /<section class="result-analysis" aria-label="Lecture de l’agent">/);
    assert.match(
      textOf(screen({ value: RAN }, undefined, { reading: { unavailable: "No model." } })),
      /Signaler une anomalie Lecture indisponible : No model\. Étapes/,
    );
    // The cause it shares with other tests, when it found one.
    assert.match(
      textOf(screen({ value: RAN }, undefined, { reading: { ...reading, cause: "the fees service" } })),
      /The amount lost its fees\. Même cause que d’autres tests : the fees service Code line 9 /,
    );
  });

  it("keeps a run that kept a trace as a recording, and says why the instance refused to", () => {
    const traced = { value: { ...RAN, traced: true } };
    const record = (): void => undefined;
    assert.match(
      screen(traced, undefined, { recorder: { record } }),
      /Signaler une anomalie<\/span><\/a><button class="oq-button oq-button-secondary" type="button"><span class="oq-button-label">En partir comme d’un enregistrement<\/span><\/button>/,
    );
    assert.match(
      screen(traced),
      /<button class="oq-button oq-button-secondary" type="button" disabled=""><span class="oq-button-label">En partir comme d’un enregistrement/,
    );
    assert.match(screen(traced, undefined, { recorder: { record, pending: true } }), /disabled=""><span class="oq-button-label">Enregistrement…<\/span>/);
    assert.match(
      textOf(screen(traced, undefined, { recorder: { record, refusal: "The trace of the run cannot be read." } })),
      /En partir comme d’un enregistrement The trace of the run cannot be read\./,
    );
    assert.doesNotMatch(screen({ value: RAN }, undefined, { recorder: { record } }), /En partir comme/);
  });

  it("shows the page at the step the address asks for, whole width, from the run of the execution", () => {
    const html = screen({ value: RAN }, 1);
    assert.match(textOf(html), /Écran à l’étape 1 Agrandir la capture ↗$/);
    assert.match(html, /<a class="test-capture-open" href="\/api\/tests\/capture\?[^"]+" target="_blank" rel="noopener">/);
    assert.match(
      html,
      /<img class="test-capture" src="\/api\/tests\/capture\?path=apps%2Fpolicy-management%2F[^"]*&amp;step=1&amp;execution=e1" alt="Capture de l’étape 1"\/>/,
    );
    assert.match(html, /<a class="test-step on" href="[^"]*&amp;step=1" aria-current="step">/);
    // A step the test does not have is no step to show: the one that failed is.
    assert.match(textOf(screen({ value: RAN }, 9)), /Écran à l’étape 2/);
  });

  it("says how a run that did not fail went, and shows the page at the last step it captured", () => {
    const { failedStep: _, expected: __, received: ___, ...rest } = READING.view!;
    const steps = rest.steps.map((step) => ({ ...step, state: "passed" as const }));
    const read = (status: "expected" | "flaky" | "skipped", shown = steps) =>
      textOf(screen({ value: { ...READING, view: { ...rest, steps: shown, status } } }));
    assert.match(read("expected"), /Réussi Ce qui s’est passé Réussit ses 2 étapes\. Étapes .* Écran à l’étape 1 /);
    assert.doesNotMatch(read("expected"), /result-actions|Signaler/);
    assert.match(read("flaky", steps.slice(0, 1)), /Instable Ce qui s’est passé Réussit son étape après une nouvelle tentative\./);
    // Without any capture, the page shown is that of the first step.
    assert.match(
      read(
        "expected",
        steps.map(({ capture: _capture, ...step }) => step),
      ),
      /Écran à l’étape 1 Aucune capture pour cette étape\./,
    );
    assert.match(
      read("skipped", []),
      /Ignoré Ce qui s’est passé A été ignoré\. Étapes 0 étape L’exécution n’a rapporté aucune étape de ce test\. Détails techniques /,
    );
  });

  it("says when the failed assertion does not say what it received", () => {
    const { expected: _, received: __, ...view } = READING.view!;
    assert.match(
      textOf(screen({ value: { ...READING, view } })),
      /Échoue à l’étape 2 sur 2\. Le message de l’assertion en échec ne dit pas ce qu’elle a obtenu/,
    );
    // A failure the report tells without a step that failed is told as such.
    const { failedStep: ___, ...unplaced } = view;
    assert.match(textOf(screen({ value: { ...READING, view: unplaced } })), /Échoué Ce qui s’est passé Échoue\. Signaler une anomalie Étapes/);
  });

  it("shows, for a step of a test of an API, what it sent and what the API answered, in place of the page", () => {
    const [first, second] = READING.view!.steps;
    const exchanged = {
      ...first!,
      exchange: { method: "GET", url: "http://ledger.test/api/customers?q=Ada", status: 200, body: { items: [{ name: "Ada" }] } },
    };
    const { capture: _capture, ...removed } = second!;
    const emptied = { ...removed, exchange: { method: "DELETE", url: "http://ledger.test/api/customers/c1", status: 204 } };
    const api = { ...RAN, view: { ...READING.view!, status: "expected" as const, steps: [exchanged, emptied] } };
    const { failedStep: _failed, ...passed } = api.view;
    const html = screen({ value: { ...api, view: passed } });
    // The last step that exchanged is shown by default: its answer has no body.
    assert.match(textOf(html), /Requête et réponse à l’étape 2 DELETE \/api\/customers\/c1 Statut 204 La réponse n’a pas de corps\.$/);
    const asked = screen({ value: { ...api, view: passed } }, 1);
    assert.match(textOf(asked), /Requête et réponse à l’étape 1 GET \/api\/customers\?q=Ada Statut 200 \{ "items": \[ \{ "name": "Ada" \} \] \}/);
    assert.match(asked, /<pre class="mono test-exchange-body" aria-label="Corps de la réponse">/);
    assert.doesNotMatch(asked, /Écran à l’étape/);
  });

  it("tells, among the steps a step holds, the block by its title and the relay by its applications, one that failed in the tone of the failure", () => {
    const view = RAN.view!;
    const [first, second] = view.steps;
    const journey: TestReading = {
      ...RAN,
      view: {
        ...view,
        steps: [
          {
            ...first!,
            steps: [
              {
                title: "Open the policy",
                state: "passed",
                duration: 9,
                role: { kind: "block", application: "policy-management", name: "openPolicy" },
                steps: [],
              },
            ],
          },
          {
            ...second!,
            steps: [
              {
                title: "Relay from customer-self-service to policy-management",
                state: "failed",
                duration: 5000,
                role: { kind: "relay", from: "customer-self-service", to: "policy-management" },
                steps: [],
              },
            ],
          },
        ],
      },
    };
    // An application the project describes is named; one it does not keeps its identifier.
    nameApplications([{ id: "customer-self-service", name: "Customer Self-Service" }]);
    const html = screen({ value: journey });
    nameApplications([]);
    assert.match(
      textOf(html),
      /Bloc · Open the policy Réussi · 224 ms 2\. Read its amounts Relais de Customer Self-Service vers policy-management Échoué · 5,0 s/,
    );
    assert.match(html, /<li class="run-substep ko"><span class="oq-outcome-icon oq-outcome-icon-failed" role="img" aria-label="Échoué">/);
  });
});
