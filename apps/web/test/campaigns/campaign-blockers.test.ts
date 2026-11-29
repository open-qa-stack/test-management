import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { CampaignResult } from "@open-qa-stack/domain/sessions";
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

describe("what keeps a campaign from passing", () => {
  it("tells how many tests failed and how many are qualified, how many of each qualification, and each failure with its qualification", () => {
    const html = render(
      createElement(CampaignBlockers, {
        results: [
          failed("search", { reading: reading("flaky_test", "Slow search") }),
          failed("filter", { reading: reading("flaky_test"), qualifications: [{ qualification: "missing_data", at: "2026-11-30T02:00:00.000Z" }] }),
          failed("sort", { reading: { unavailable: "No model." } }),
          failed("export", { reading: reading("flaky_test") }),
          { ...failed("open"), verdict: "passed" },
        ],
      }),
    );
    assert.equal(
      textOf(html),
      "Ce qui empêche de passer 4 échecs · 3 qualifiés 2 tests fragiles · 1 donnée absente · 1 non qualifié search Slow search Test fragile lecture de l’agent filter Données absentes sort Non qualifié export Test fragile lecture de l’agent",
    );
    assert.ok(linksOf(html).includes(`#/executions/result?id=e1&path=${encodeURIComponent("apps/shop/tests/search.spec.ts")}`));
    // A single failure, qualified, says so without a count of those left.
    assert.match(
      textOf(render(createElement(CampaignBlockers, { results: [failed("search", { reading: reading("missing_data") })] }))),
      /^Ce qui empêche de passer 1 échec · 1 qualifié 1 donnée absente /,
    );
  });

  it("is nothing while no test failed", () => {
    assert.equal(render(createElement(CampaignBlockers, { results: [{ ...failed("open"), verdict: "passed" }] })), "");
  });
});
