import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { CampaignResult, ListedDefect } from "@open-qa-stack/domain/sessions";
import { CampaignBlockers } from "../../src/campaigns/campaign-blockers.tsx";
import { linksOf, render, textOf } from "../render.ts";

/** A failed test of the campaign, with what a case adds of its qualification. */
const failed = (title: string, extra: Partial<CampaignResult> = {}): CampaignResult => ({
  path: `apps/shop/tests/${title}.spec.ts`,
  title,
  verdict: "failed",
  execution: "e1",
  ranAt: "2026-11-30T01:00:00.000Z",
  ...extra,
});

const reading = (qualification: "flaky_test" | "missing_data", cause?: string) => ({
  qualification,
  confidence: 0.6,
  sources: [{ kind: "history" as const, reference: "failed 3 of 10" }],
  text: "It fails now and then.",
  ...(cause === undefined ? {} : { cause }),
});

/** A defect reported of a test, which keeps its campaign from passing. */
const defect = (title: string): ListedDefect => ({
  id: "D-3",
  title: "The search answers 16 items",
  severity: "S2",
  description: "",
  test: { path: `apps/shop/tests/${title}.spec.ts`, title },
  execution: "e1",
  status: "open",
  openedAt: "2026-11-30T03:00:00.000Z",
  version: 1,
  stage: "open",
  blocks: [{ id: "c1", name: "Recette 4.2" }],
});

describe("what keeps a campaign from passing", () => {
  it("tells each failure by the defect reported of it, or else by its qualification, a person's or the analyst's reading, with the cause it shares", () => {
    const html = render(
      createElement(CampaignBlockers, {
        results: [
          failed("search", { reading: reading("flaky_test", "Slow search") }),
          failed("filter", {
            reading: reading("flaky_test", "No customers"),
            qualifications: [{ qualification: "missing_data", at: "2026-11-30T02:00:00.000Z" }],
          }),
          failed("sort", { reading: { unavailable: "No model." } }),
          failed("export"),
          { ...failed("open"), verdict: "passed" },
        ],
        defects: [defect("export")],
      }),
    );
    assert.equal(
      textOf(html),
      "Bloquants Test fragile search Slow search · lecture de l’agent Données absentes filter No customers Non qualifié sort S2 The search answers 16 items D-3 · à traiter",
    );
    assert.match(html, /<span class="oq-status oq-tone-warn">S2<\/span>/);
    // The analyst's reading in the tint of the agents, a person's qualification in plain ink.
    assert.match(html, /<span class="oq-status oq-tone-ai">Test fragile<\/span>/);
    assert.match(html, /<span class="oq-status oq-tone-neutral">Données absentes<\/span>/);
    assert.ok(linksOf(html).includes(`#/executions/result?id=e1&path=${encodeURIComponent("apps/shop/tests/search.spec.ts")}`));
  });

  it("is nothing while no test failed", () => {
    assert.equal(render(createElement(CampaignBlockers, { results: [{ ...failed("open"), verdict: "passed" }], defects: [] })), "");
  });
});
