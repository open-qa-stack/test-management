import assert from "node:assert/strict";
import { createElement } from "react";
import type { QuestionStep } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { QuestionCard } from "../../src/agent/question-card.tsx";
import { render, textOf } from "../render.ts";

/** A question of the writer, with two answers it proposes. */
const ASKED: QuestionStep = { kind: "question", at: "14:44:07", role: "writer", question: "Spec or screen?", choices: ["spec", "screen"] };

describe("the card of a question of an agent", () => {
  it("names who asks and what, and offers the answers it proposes as buttons that send one, while it waits", () => {
    const html = render(createElement(QuestionCard, { step: ASKED, onSay: () => undefined }));
    assert.match(
      textOf(html),
      /^Rédacteur pose une question 14:44:07 Spec or screen\? spec screen En attente d’une réponse : la vôtre, ou celle de l’Arbitre\.$/,
    );
    assert.match(html, /<form><input type="hidden" name="message" value="spec"\/><button type="submit" class="btn sm primary">spec<\/button><\/form>/);
  });

  it("lists the answers it proposes without buttons where nothing may be sent, and none when it proposes none", () => {
    assert.match(textOf(render(createElement(QuestionCard, { step: ASKED }))), /Spec or screen\? spec · screen En attente/);
    assert.doesNotMatch(render(createElement(QuestionCard, { step: ASKED })), /<button/);
    assert.match(
      textOf(render(createElement(QuestionCard, { step: { ...ASKED, role: "auditor", choices: [] } }))),
      /^auditor pose une question 14:44:07 Spec or screen\? En attente/,
    );
  });

  it("tells the answer and who gave it, once it was given", () => {
    assert.match(
      textOf(render(createElement(QuestionCard, { step: { ...ASKED, answer: { text: "Keep the spec.", by: "arbiter" } } }))),
      /Réponse de l’Arbitre : Keep the spec\.$/,
    );
    assert.match(
      textOf(render(createElement(QuestionCard, { step: { ...ASKED, role: "planner", answer: { text: "Yes.", by: "person" } } }))),
      /^Planificateur pose une question .* Votre réponse : Yes\.$/,
    );
    // An agent the console does not picture is marked by the state of its question: waiting, then answered.
    assert.match(render(createElement(QuestionCard, { step: { ...ASKED, role: "auditor" } })), /<span class="act-state warn" aria-hidden="true">/);
    assert.match(
      render(createElement(QuestionCard, { step: { ...ASKED, role: "auditor", answer: { text: "Yes.", by: "person" } } })),
      /<section class="result-card question"><header><div class="lead"><span class="act-state ok" aria-hidden="true">/,
    );
  });
});
