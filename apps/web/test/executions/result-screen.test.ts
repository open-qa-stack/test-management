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

  it("says how the test ended and where it failed, what it expected and found, then its steps, and shows the page at the step that failed", () => {
    const html = screen({ value: RAN });
    const text = textOf(html);
    assert.match(
      text,
      /^\d+ nov\.(?: 2026)? à \d\d:\d\d lakeside-tests \/ Exécutions \/ \d+ nov\.(?: 2026)? à \d\d:\d\d \/ Display the detail of a policy Display the detail of a policy Fiche du test /,
    );
    assert.match(text, /Échoué Échoue à l’étape 2 sur 2\. Attendu "1500 CHF" Obtenu "250 CHF" Signaler une anomalie/);
    assert.match(html, /<section class="run-outcome ko" aria-label="Issue du test">/);
    assert.match(html, /<div class="run-compare-part ko"><dt>Obtenu<\/dt><dd class="mono">&quot;250 CHF&quot;<\/dd><\/div>/);
    assert.ok(linksOf(html).includes(`#/tests/view?path=${encodeURIComponent(DETAIL.path)}&panel=report`));
    assert.match(
      text,
      /Étapes · 2 étapes ← → pour changer d’étape 1\. Open the policy of the customer Fill the search Réussi · 224 ms 2\. Read its amounts Échoué · 5,0 s · attendu "1500 CHF", obtenu "250 CHF"/,
    );
    assert.match(html, /<span class="test-step-facts ko">Échoué · /);
    // The step that failed is shown: the run kept no capture of it.
    assert.match(text, /Écran à l’étape 2 Aucune capture pour cette étape\. Détails techniques/);
    assert.match(
      html,
      /<a class="test-step failed on" href="#\/executions\/result\?id=e1&amp;path=apps%2Fpolicy-management%2F[^"]*&amp;step=2" aria-current="step">/,
    );
    assert.match(
      text,
      /Détails techniques Error: expect\(locator\)\.toHaveText\(\) at policy-detail-nominal\.spec\.ts:9 opened apps\/policy-management\/tests\/policies\/policy-detail\/policy-detail-nominal\.spec\.ts \/work\/\.oqas\/test-results\/trace\.zip$/,
    );
  });

  it("goes from the step shown to the one before or after, and no further than the first and the last", () => {
    const view = READING.view!;
    assert.deepEqual([stepBeside(view, undefined, -1), stepBeside(view, undefined, 1)], [1, undefined]);
    assert.deepEqual([stepBeside(view, 1, -1), stepBeside(view, 1, 1)], [undefined, 2]);
    assert.equal(stepBeside({ ...view, steps: [], failedStep: 1 }, undefined, 1), undefined);
  });

  it("tells the keys that change step only where there are several", () => {
    const [first] = READING.view!.steps;
    const one = { ...RAN, view: { ...READING.view!, steps: [first!] } };
    assert.doesNotMatch(textOf(screen({ value: one })), /pour changer d’étape/);
  });

  it("opens the trace of the test first, only when its run kept one", () => {
    const trace = "#/executions/trace?id=e1&path=apps%2Fpolicy-management%2F";
    assert.match(
      screen({ value: { ...RAN, traced: true } }),
      /<div class="run-outcome-actions"><a class="btn primary" href="#\/executions\/trace\?[^"]+">Ouvrir la trace Playwright<\/a><button [^>]+>En partir comme d’un enregistrement<\/button><a class="btn" href=/,
    );
    assert.ok(linksOf(screen({ value: { ...RAN, traced: true } })).some((link) => link.startsWith(trace)));
    assert.ok(!linksOf(screen({ value: { ...RAN, traced: false } })).some((link) => link.startsWith(trace)));
  });

  it("says what the analyst read of the failure, as coming from an agent", () => {
    const reading: ResultReading = {
      qualification: "probable_regression",
      confidence: 0.8,
      sources: [{ kind: "code", reference: "line 9" }],
      text: "The amount lost its fees.",
    };
    assert.match(
      textOf(screen({ value: RAN }, undefined, { reading })),
      /Obtenu "250 CHF" Lecture de l’agent Régression probable confiance 0,80 The amount lost its fees\. Code line 9 Signaler/,
    );
    assert.match(screen({ value: RAN }, undefined, { reading }), /<section class="failure-reading" aria-label=/);
  });

  it("keeps a run that kept a trace as a recording, and says why the instance refused to", () => {
    const traced = { value: { ...RAN, traced: true } };
    const record = (): void => undefined;
    assert.match(
      screen(traced, undefined, { recorder: { record } }),
      /Ouvrir la trace Playwright<\/a><button type="button" class="btn">En partir comme d’un enregistrement<\/button>/,
    );
    assert.match(screen(traced), /<button type="button" class="btn" disabled="">En partir comme d’un enregistrement<\/button>/);
    assert.match(screen(traced, undefined, { recorder: { record, pending: true } }), /disabled="">Enregistrement…<\/button>/);
    assert.match(
      textOf(screen(traced, undefined, { recorder: { record, refusal: "The trace of the run cannot be read." } })),
      /Signaler une anomalie The trace of the run cannot be read\./,
    );
    assert.doesNotMatch(screen({ value: RAN }, undefined, { recorder: { record } }), /En partir comme/);
  });

  it("shows the page at the step the address asks for, whole width, from the run of the execution", () => {
    const html = screen({ value: RAN }, 1);
    assert.match(textOf(html), /Écran à l’étape 1 Agrandir la capture ↗ Détails/);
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
    assert.match(read("expected"), /Réussi Réussit ses 2 étapes\. Étapes .* Écran à l’étape 1 /);
    assert.doesNotMatch(read("expected"), /run-outcome-actions|Signaler/);
    assert.match(read("flaky", steps.slice(0, 1)), /Instable Réussit son étape après une nouvelle tentative\./);
    // Without any capture, the page shown is that of the first step.
    assert.match(
      read(
        "expected",
        steps.map(({ capture: _capture, ...step }) => step),
      ),
      /Écran à l’étape 1 Aucune capture pour cette étape\./,
    );
    assert.match(read("skipped", []), /Ignoré A été ignoré\. .*Étapes · 0 étape L’exécution n’a rapporté aucune étape de ce test\. Détails techniques /);
  });

  it("says when the failed assertion does not say what it received", () => {
    const { expected: _, received: __, ...view } = READING.view!;
    assert.match(
      textOf(screen({ value: { ...READING, view } })),
      /Échoue à l’étape 2 sur 2\. Le message de l’assertion en échec ne dit pas ce qu’elle a obtenu/,
    );
    // A failure the report tells without a step that failed is told as such.
    const { failedStep: ___, ...unplaced } = view;
    assert.match(textOf(screen({ value: { ...READING, view: unplaced } })), /Échoué Échoue\. Signaler une anomalie Étapes/);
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
    assert.match(textOf(html), /Requête et réponse à l’étape 2 DELETE \/api\/customers\/c1 Statut 204 La réponse n’a pas de corps\. Détails techniques/);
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
      /Bloc · Open the policy Réussi · 224 ms 2\. Read its amounts Relais de Customer Self-Service vers policy-management · Échoué Échoué · 5,0 s/,
    );
    assert.match(html, /<li class="ko">Relais de Customer Self-Service vers policy-management · Échoué<\/li>/);
  });
});
