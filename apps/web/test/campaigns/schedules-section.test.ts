import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { ScheduleList, ScheduleOverview } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../../src/api/polled-state.ts";
import { SchedulesSection, type ScheduleGesture } from "../../src/campaigns/schedules-section.tsx";
import type { PlanningState } from "../../src/campaigns/campaigns-screen.tsx";
import { executionHref } from "../../src/executions/executions-paths.ts";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { OVERVIEWS } from "./campaigns-fixture.ts";

/** The section of the scheduled launches, in the state given, as HTML. */
const section = (
  state: PolledState<ScheduleList>,
  environments: readonly string[] = ["local", "staging"],
  planning: PlanningState = { pending: false },
  formOpen?: boolean,
): string =>
  render(
    createElement(SchedulesSection, {
      state,
      campaigns: OVERVIEWS,
      environments,
      tests: 4,
      planning,
      onPlan: () => undefined,
      onGesture: () => undefined,
      ...(formOpen === undefined ? {} : { formOpen }),
    }),
  );

/** A schedule that says nothing of what it launches, nor of when it ran. */
const BARE: ScheduleOverview = { id: "s1", name: "Nuit", timing: { time: "03:12" }, active: true, createdAt: "2026-11-30T09:00:00.000Z" };

const NEXT = "2026-12-01T02:12:00.000Z";

const NIGHTLY: ScheduleOverview = {
  ...BARE,
  environment: "local",
  next: NEXT,
  lastExecution: { id: "e1", ranAt: "2026-11-30T02:12:05.000Z", failed: 1, total: 3 },
};

describe("the scheduled launches", () => {
  it("are read, then listed with when they run, what they launch, when they run next and what came of them last", () => {
    assert.match(textOf(section({})), /Lancements planifiés .* Lecture des lancements planifiés…/);
    assert.match(textOf(section({ unread: "L’instance ne répond pas." })), /L’instance ne répond pas\./);
    assert.match(textOf(section({ value: { items: [] } })), /Aucun lancement planifié$/);
    const html = section({
      value: {
        items: [
          NIGHTLY,
          {
            ...BARE,
            id: "s2",
            name: "Lundi",
            timing: { time: "05:00", day: "monday" },
            campaign: "c1",
            active: false,
            lastExecution: { id: "e2", ranAt: "2026-11-30T04:00:00.000Z", failed: 0, total: 2 },
            last: { at: "2026-11-30T04:00:00.000Z", refusal: "A session runs its tests." },
          },
          { ...BARE, id: "s3", name: "Tout", campaign: "gone", next: NEXT },
          { ...BARE, id: "s4", name: "Sans environnement", next: NEXT },
        ],
      },
    });
    const text = textOf(html);
    assert.match(text, /Nuit Tous les jours à 03:12 · Tests sur local · Prochain lancement : .* Dernière : 1 échec sur 3 → Mettre en pause Lundi/);
    assert.match(
      text,
      /Lundi Le lundi à 05:00 · Campagne Recette 4\.2 · En pause · Rien lancé le .*: A session runs its tests\. Dernière : 0 échec sur 2 → Reprendre/,
    );
    assert.match(text, /Tout Tous les jours à 03:12 · Campagne supprimée · /);
    assert.match(text, /Sans environnement Tous les jours à 03:12 · Tous les tests · /);
    assert.deepEqual(linksOf(html), ["#/campaigns?panel=schedule", executionHref("e1"), executionHref("e2")]);
    // Each row is removed by a button its label names.
    assert.equal(html.match(/aria-label="Supprimer"/g)?.length, 4);
  });

  it("are scheduled in a panel by a form of a name, a time, a day, and every test against an environment or a campaign not closed", () => {
    assert.deepEqual(linksOf(section({ value: { items: [] } })), ["#/campaigns?panel=schedule"]);
    assert.doesNotMatch(section({ value: { items: [] } }), /<form|<dialog/);
    const html = section({ value: { items: [] } }, ["local", "staging"], { pending: false }, true);
    const panel = html.slice(html.indexOf("<dialog"));
    assert.match(
      textOf(panel),
      /^Planifier un lancement Des tests qui se lancent seuls, chaque jour ou un jour de la semaine\. Nom du lancement Heure Jour Tous les jours lundi .* dimanche Ce qu’il lance Tous les tests Parmi les 4 du dépôt\. Campagne Tout le dépôt 0 test choisi Campagne Recette 4\.2 2 tests choisis Environnement des tests local staging À l’heure de cette machine, tant que la console tourne\. Annuler Planifier$/,
    );
    assert.match(panel, /<input type="radio" name="what" value="c1"\/>/);
    // Before the instance said how many tests the repository holds, every test is offered without their number.
    const unread = render(
      createElement(SchedulesSection, {
        state: { value: { items: [] } },
        campaigns: OVERVIEWS,
        environments: ["local"],
        planning: { pending: false },
        onPlan: () => undefined,
        onGesture: () => undefined,
        formOpen: true,
      }),
    );
    assert.match(textOf(unread.slice(unread.indexOf("<dialog"))), / Ce qu’il lance Tous les tests Campagne Tout le dépôt /);
    assert.match(panel, /<button class="oq-button oq-button-primary" type="submit" form="schedule-plan">/);
    assert.match(section({ value: { items: [] } }, [], { pending: false }, true), /<input class="oq-input" type="text" id="[^"]+" name="environment"\/>/);
    const refused = section({ value: { items: [] } }, [], { pending: false, refusal: "No." }, true);
    assert.match(textOf(refused), /No\. Annuler Planifier$/);
    assert.match(textOf(section({ value: { items: [] } }, [], { pending: true }, true)), /Annuler Planification…$/);
  });

  it("asks for the gesture a button of a row names", () => {
    const asked: string[] = [];
    const onGesture = (id: string, gesture: ScheduleGesture): number => asked.push(`${gesture} ${id}`);
    const items = [NIGHTLY, { ...NIGHTLY, id: "s2", active: false }];
    const node = createElement(SchedulesSection, {
      state: { value: { items } },
      campaigns: [],
      environments: [],
      planning: { pending: false },
      onPlan: () => undefined,
      onGesture,
    });
    for (const button of elementsOf(node, "button")) if (button["onClick"] !== undefined) (button["onClick"] as () => void)();
    assert.deepEqual(asked, ["pause s1", "remove s1", "resume s2", "remove s2"]);
  });
});
