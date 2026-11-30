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
): string =>
  render(createElement(SchedulesSection, { state, campaigns: OVERVIEWS, environments, planning, onPlan: () => undefined, onGesture: () => undefined }));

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
    assert.match(textOf(section({ value: { items: [] } })), /Aucun lancement planifié\./);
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
    assert.match(
      text,
      /Nuit Tous les jours à 03:12 · Tests sur local Prochain lancement : .* Dernière exécution : 1 échec sur 3 tests → Mettre en pause Supprimer/,
    );
    assert.match(
      text,
      /Lundi Le lundi à 05:00 · Campagne Recette 4\.2 En pause Rien lancé le .*: A session runs its tests\. Dernière exécution : 0 échec sur 2 tests → Reprendre/,
    );
    assert.match(text, /Tout Tous les jours à 03:12 · Campagne supprimée/);
    assert.match(text, /Sans environnement Tous les jours à 03:12 · Tous les tests/);
    assert.deepEqual(linksOf(html), [executionHref("e1"), executionHref("e2")]);
  });

  it("are scheduled by a form of a name, a time, a day, and every test against an environment or a campaign not closed", () => {
    const html = section({ value: { items: [] } });
    assert.match(
      textOf(html),
      /Planifier un lancement Nom du lancement Heure Jour Tous les jours lundi .* dimanche Ce qu’il lance Tous les tests .* Environnement des tests local staging Planifier$/,
    );
    assert.match(html, /<option value="c1">Campagne Recette 4\.2<\/option>/);
    assert.match(html, /<input name="environment"\/>|<select name="environment"/);
    assert.match(section({ value: { items: [] } }, []), /<input name="environment"\/>/);
    const refused = section({ value: { items: [] } }, [], { pending: false, refusal: "No." });
    assert.match(textOf(refused), /No\. Planifier$/);
    assert.match(textOf(section({ value: { items: [] } }, [], { pending: true })), /Planification…$/);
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
