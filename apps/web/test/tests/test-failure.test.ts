import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ExecutionResult, TestExecution } from "@open-qa-stack/domain/sessions";
import { TestFailure, type TestFailureProps } from "../../src/tests/test-failure.tsx";
import { at, linksOf, render, textOf } from "../render.ts";
import { DETAIL } from "./tests-fixture.ts";

const RESULT: ExecutionResult = { path: DETAIL.path, title: DETAIL.title, project: "policy-management", verdict: "failed", durationMs: 6400 };

/** The card of a test whose latest execution is the one given, as HTML. */
const card = (result: ExecutionResult | undefined, report?: string, qualify?: Pick<TestFailureProps, "qualifying" | "onQualify">): string => {
  const latest: TestExecution | undefined =
    result === undefined ? undefined : { id: "e1", origin: "manual", ranAt: "2026-11-19T10:00:00.000Z", environment: "local", result };
  return render(createElement(TestFailure, { path: DETAIL.path, steps: 3, latest, ...(report === undefined ? {} : { report }), ...qualify }));
};

describe("the failure a test opens on", () => {
  it("says the step it failed at out of how many, when and where, leads to that result, and folds what to do", () => {
    const html = card({ ...RESULT, version: 2, failure: { step: { number: 2, title: "Read its amounts" }, expected: "hidden", received: "visible" } });
    assert.match(html, /^<section class="test-failure" aria-label="Dernier échec"><div class="oq-notice oq-notice-ko oq-notice-titled"/);
    assert.match(html, /<details class="oq-disclosure"><summary class="oq-disclosure-summary">.*Que faire \?/);
    assert.match(
      textOf(html),
      /^Échoué à l’étape 2 sur 3 19 nov\.(?: 2026)? à \d\d:\d\d · 6 s · Lancement manuel · local · v2 · Voir le dernier résultat Que faire \? Qualifier, demander à l’agent, signaler Attendu hidden Obtenu visible Lisez d’abord le résultat/,
    );
    assert.equal(linksOf(html)[0], `#/executions/result?id=e1&path=${encodeURIComponent(DETAIL.path)}`);
  });

  it("asks the agent, with the request written, and reports a defect when it can", () => {
    const html = card({ ...RESULT, failure: { step: { number: 2, title: "Read its amounts" } } }, "#/tests/view?panel=report");
    const [, ask, report] = linksOf(html);
    assert.match(
      at(ask!).query["request"]!,
      /^Le test « Display the detail of a policy » \(apps\/.*\) échoue à l’étape 2 \(Read its amounts\)\. Cherche pourquoi\./,
    );
    assert.equal(report, "#/tests/view?panel=report");
    assert.doesNotMatch(textOf(html), /Attendu|Obtenu/);
    assert.match(
      textOf(card({ ...RESULT, failure: { message: "Error: timeout" } })),
      /^Error: timeout Échoué · 19 nov\. .* Voir le dernier résultat Que faire/,
    );
    assert.match(at(linksOf(card(RESULT))[1]!).query["request"]!, /spec\.ts\) échoue\. Cherche/);
    assert.match(textOf(card(RESULT)), /^Échoué 19 nov\./);
    assert.doesNotMatch(card(RESULT), /Signaler/);
  });

  it("shows what the analyst read of the failure, as an agent's reading with its confidence, its cause and its sources, or why it read nothing", () => {
    const html = card({
      ...RESULT,
      failure: { message: "Error: timeout" },
      reading: {
        qualification: "intended_change",
        confidence: 0.9,
        sources: [
          { kind: "failure", reference: "step 2: expected Policies, received Contracts" },
          { kind: "history", reference: "passed in the 10 runs before" },
        ],
        text: "The heading was renamed on purpose.",
        cause: "Heading renamed",
      },
    });
    assert.match(
      html,
      /<section class="failure-reading" aria-label="Lecture de l’agent"><header class="failure-reading-head"><span class="oq-status oq-tone-ai">/,
    );
    assert.match(
      textOf(html),
      /signaler Lecture de l’agent Changement voulu confiance 0,90 The heading was renamed on purpose\. Même cause que d’autres tests : Heading renamed Échec step 2: expected Policies, received Contracts Historique passed in the 10 runs before Lisez/,
    );
    const alone = card({
      ...RESULT,
      reading: { qualification: "flaky_test", confidence: 0.4, sources: [{ kind: "code", reference: "line 12" }], text: "It waits on a fixed delay." },
    });
    assert.match(textOf(alone), /Test fragile confiance 0,40 It waits on a fixed delay\. Code line 12 Lisez/);
    assert.match(
      textOf(card({ ...RESULT, reading: { unavailable: "The model could not be reached." } })),
      /Lecture indisponible : The model could not be reached\. Lisez/,
    );
  });

  it("shows how a person qualified the failure in place of the reading, which it folds, and offers the form that qualifies it", () => {
    const reading = {
      qualification: "probable_regression",
      confidence: 0.7,
      sources: [{ kind: "history", reference: "passed before" }],
      text: "It passed before.",
    } as const;
    const qualified = {
      ...RESULT,
      reading,
      qualifications: [
        { qualification: "flaky_test", at: "2026-11-19T11:00:00.000Z" },
        { qualification: "missing_data", comment: "No policy on that day.", at: "2026-11-19T12:00:00.000Z" },
      ],
    } as const;
    const onQualify = () => undefined;
    const html = card(qualified, undefined, { qualifying: { pending: false, kept: true }, onQualify });
    assert.match(
      textOf(html),
      /Qualifié par la personne : Données absentes 19 nov\.(?: 2026)? à \d\d:\d\d No policy on that day\. Voir la lecture de l’agent Lecture de l’agent Régression probable/,
    );
    assert.match(html, /<details><summary class="small">Voir la lecture de l’agent<\/summary>/);
    // The form confirms the reading in one press, or takes another qualification, the last one chosen first.
    assert.match(html, /<button type="submit" class="btn" value="probable_regression" name="confirmed">Confirmer la lecture de l’agent<\/button>/);
    assert.match(html, /<option value="missing_data" selected="">Données absentes<\/option>/);
    assert.match(html, /<input type="hidden" name="execution" value="e1"\/><input type="hidden" name="title" value="Display the detail of a policy"\/>/);
    assert.match(textOf(html), /Qualification enregistrée\./);
    // A qualification without a comment, of a failure the analyst did not read, offers no confirmation, and the reading first when none qualified it.
    const unread = card({ ...RESULT, qualifications: [{ qualification: "flaky_test", at: "2026-11-19T11:00:00.000Z" }] }, undefined, {
      qualifying: { pending: true },
      onQualify,
    });
    assert.doesNotMatch(unread, /confirmed|<details>/);
    assert.match(textOf(unread), /Qualifié par la personne : Test fragile 19 nov\..* Enregistrement de la qualification…/);
    assert.match(unread, /<button type="submit" class="btn" disabled="">Qualifier l’échec<\/button>/);
    const fresh = card({ ...RESULT, reading }, undefined, { qualifying: { pending: false, refusal: "No such failed test." }, onQualify });
    assert.match(fresh, /<option value="probable_regression" selected="">/);
    assert.match(textOf(fresh), /No such failed test\./);
    assert.match(card(RESULT, undefined, { qualifying: { pending: false }, onQualify }), /<option value="probable_regression" selected="">/);
    // Without what keeps a qualification, no form.
    assert.doesNotMatch(card({ ...RESULT, reading }), /<form/);
  });

  it("is nothing for a test that passed, or never ran", () => {
    assert.equal(card({ ...RESULT, verdict: "passed" }), "");
    assert.equal(card(undefined), "");
  });
});
