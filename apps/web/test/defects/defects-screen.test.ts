import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { DefectList } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { defectsHref, defectViewOf } from "../../src/defects/defects-paths.ts";
import { DefectsScreen, type DefectsControls, type FailingTests } from "../../src/defects/defects-screen.tsx";
import { parseRoute } from "../../src/routing/route.ts";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { DEFECTS } from "./defects-fixture.ts";

/** The screen of an address, with what the instance told, as HTML. */
const screen = (hash: string, defects: PolledState<DefectList> = { value: DEFECTS }, controls?: DefectsControls, failing?: FailingTests): string =>
  render(
    createElement(DefectsScreen, {
      project: "lakeside-tests",
      view: defectViewOf(parseRoute(hash)),
      defects,
      ...(controls === undefined ? {} : { controls }),
      ...(failing === undefined ? {} : { failing }),
    }),
  );

/** What the person does on the screen, which a static rendering never calls. */
const CONTROLS: DefectsControls = { change: () => assert.fail("nothing is moved") };

describe("the views of the defects in the address", () => {
  it("are those to deal with by default, and are written back the same", () => {
    assert.deepEqual(
      ["#/defects", "#/defects?view=to_replay", "#/defects?view=closed", "#/defects?view=other"].map((hash) => defectViewOf(parseRoute(hash))),
      ["open", "to_replay", "closed", "open"],
    );
    assert.deepEqual([defectsHref(), defectsHref("to_replay"), defectsHref("closed")], ["#/defects", "#/defects?view=to_replay", "#/defects?view=closed"]);
  });
});

describe("the defects reported from tests that failed", () => {
  it("say they are read until the instance told them, and why it could not", () => {
    assert.equal(textOf(screen("#/defects", {})), "Anomalies Lecture des anomalies Elles apparaissent dès que l’instance a répondu.");
    assert.match(textOf(screen("#/defects", { unread: "L’instance ne répond pas." })), /Lecture des anomalies L’instance ne répond pas\.$/);
    assert.match(
      textOf(screen("#/defects", { value: DEFECTS, unread: "L’instance ne répond pas." })),
      /ce qu’il faut rejouer\. L’instance ne répond pas\. Ouvertes 1/,
    );
  });

  it("list each view with how many it holds, each defect with its severity, where it stands, its test and what can be done of it", () => {
    const html = screen("#/defects", { value: DEFECTS }, CONTROLS);
    assert.match(
      textOf(html),
      /rejouer\. Ouvertes 1 À rejouer 1 Fermées 2 Réf\. Titre · test lié Sévérité État Signalée le Gestes D-3 The premium shows 0 Display the detail of a policy S1 · bloquante à traiter 26 nov\. Marquer corrigée Fermer$/,
    );
    assert.ok(linksOf(html).includes("#/tests/view?path=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail.spec.ts"));
    assert.match(
      textOf(screen("#/defects?view=to_replay", { value: DEFECTS }, CONTROLS)),
      /D-2 The dates are swapped .* S3 · mineure corrigée · à rejouer .* Fermer Rouvrir$/,
    );
    assert.match(
      textOf(screen("#/defects?view=closed", { value: DEFECTS }, CONTROLS)),
      /D-1 The name is cut .* S4 · cosmétique corrigée · rejouée au vert .* Fermer Rouvrir D-0 A typo .* S2 · majeure fermée .* Rouvrir$/,
    );
    // Without what makes them, or while one is under way, the gestures wait; a refusal says why.
    assert.match(
      screen("#/defects"),
      /<button class="oq-button oq-button-secondary oq-button-sm" type="button" disabled=""><span class="oq-button-label">Marquer corrigée<\/span><\/button>/,
    );
    assert.match(
      screen("#/defects", { value: DEFECTS }, { ...CONTROLS, pending: "D-3" }),
      /<button class="oq-button oq-button-secondary oq-button-sm" type="button" disabled=""><span class="oq-button-label">Fermer<\/span><\/button>/,
    );
    assert.match(
      textOf(screen("#/defects", { value: DEFECTS }, { ...CONTROLS, refusal: "L’instance ne garde plus cette anomalie." })),
      /rejouer\. L’instance ne garde plus cette anomalie\. Ouvertes/,
    );
  });

  it("tell the campaigns an open defect keeps from passing, each leading to its campaign", () => {
    const [first, ...others] = DEFECTS.items;
    const blocks = [
      { id: "c1", name: "Release 4.2" },
      { id: "c2", name: "Nightly" },
    ];
    const html = screen("#/defects", { value: { ...DEFECTS, items: [{ ...first!, blocks }, ...others] } }, CONTROLS);
    assert.match(textOf(html), /Display the detail of a policy Release 4\.2 · empêche de passer Nightly · empêche de passer S1 · bloquante à traiter 26 nov/);
    assert.ok(
      ["#/campaigns/view?id=c1", "#/campaigns/view?id=c2"].every((link) => linksOf(html).includes(link)),
      linksOf(html).join(" "),
    );
  });

  it("say when a view holds none, as tabs over a card until a defect is reported, as filters over it then", () => {
    const none = { items: [], counts: { open: 0, toReplay: 0, closed: 0 } };
    const html = screen("#/defects", { value: none });
    assert.match(
      textOf(html),
      /rejouer\. Ouvertes 0 À rejouer 0 Fermées 0 Aucune anomalie ouverte Une anomalie se signale depuis un test en échec, quand l’analyse montre que l’application est en cause\.$/,
    );
    assert.match(html, /<nav class="oq-tabs" aria-label="Vues des anomalies"><a class="oq-tab" href="#\/defects" aria-current="page">/);
    assert.match(
      screen("#/defects?view=closed", { value: { ...DEFECTS, items: DEFECTS.items.slice(0, 1) } }),
      /<nav class="oq-filters" aria-label="Vues des anomalies">/,
    );
    assert.match(textOf(screen("#/defects?view=to_replay", { value: none })), /Rien à rejouer /);
    assert.match(textOf(screen("#/defects?view=closed", { value: none })), /Aucune anomalie fermée /);
  });

  it("lead from the open view without a defect to the tests that failed, as of the latest execution, and tell them over the defects once there are some", () => {
    const none = { items: [], counts: { open: 0, toReplay: 0, closed: 0 } };
    const failing = { count: 12, ranAt: "2026-11-27T19:42:00.000Z" };
    const html = screen("#/defects", { value: none }, CONTROLS, failing);
    assert.match(
      textOf(html),
      /Aucune anomalie ouverte, mais 12 tests ont échoué Depuis l’exécution du 27 nov\.(?: 2026)? à 19:42\. Une anomalie se signale depuis un test en échec, quand l’analyse montre que l’application est en cause\. Voir les 12 tests échoués$/,
    );
    assert.match(html, /oq-mark-failing/);
    assert.deepEqual(linksOf(html).at(-1), "#/tests?outcome=failed");
    assert.match(textOf(screen("#/defects", { value: none }, CONTROLS, { ...failing, count: 1 })), /mais un test a échoué .* Voir le test échoué$/);
    const told = screen("#/defects", { value: DEFECTS }, CONTROLS, failing);
    assert.match(textOf(told), /rejouer\. 12 tests ont échoué, depuis l’exécution du 27 nov\.(?: 2026)? à 19:42\. Voir les 12 tests échoués Ouvertes 1 /);
    assert.match(told, /<div class="oq-notice oq-notice-ko" role="alert"><span class="oq-outcome-icon oq-outcome-icon-failed" aria-hidden="true">/);
    // The other views say nothing of the tests that failed.
    assert.doesNotMatch(textOf(screen("#/defects?view=closed", { value: none }, CONTROLS, failing)), /échoué/);
  });

  it("moves the defect a gesture is of, to where the gesture says", () => {
    const moved: [string, string][] = [];
    const node = createElement(DefectsScreen, {
      project: "lakeside-tests",
      view: "open",
      defects: { value: DEFECTS },
      controls: { change: (id, status) => moved.push([id, status]) },
    });
    for (const button of elementsOf(node, "button")) (button["onClick"] as () => void)();
    assert.deepEqual(moved, [
      ["D-3", "fixed"],
      ["D-3", "closed"],
    ]);
  });
});
