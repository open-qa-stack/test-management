import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Campaign } from "@open-qa-stack/domain";
import { overviewLine, progressLines } from "../../src/output/campaign-lines.ts";

const PATH = "apps/shop/tests/orders/search.spec.ts";
const CAMPAIGN: Campaign = {
  id: "c1",
  name: "Release 1",
  environment: "staging",
  status: "in_progress",
  createdAt: "2026-11-22T08:00:00.000Z",
  tests: [{ path: PATH, title: "search" }],
};

describe("a campaign, as a command writes it", () => {
  it("counts the verdicts its tests came to, in the order a person reads them, leaving out those none came to", () => {
    assert.equal(
      overviewLine({ ...CAMPAIGN, counts: { passed: 3, flaky: 1, failed: 2, skipped: 0, not_run: 4 } }),
      "c1  Release 1  in progress  staging  1 test: 3 passed, 1 passed on a retry, 2 failed, 4 not run",
    );
    assert.equal(
      overviewLine({ ...CAMPAIGN, tests: [], counts: { passed: 0, flaky: 0, failed: 0, skipped: 0, not_run: 0 } }),
      "c1  Release 1  in progress  staging  0 tests",
    );
  });

  it("tells each of its tests with the verdict it came to, and the execution that gave it", () => {
    assert.deepEqual(progressLines({ campaign: CAMPAIGN, results: [{ path: PATH, title: "search", verdict: "flaky", execution: "e1" }] }), [
      "c1  Release 1  in progress  staging  1 test",
      `flaky   ${PATH} › search, execution e1`,
    ]);
  });

  it("tells of each failure how it stands qualified: by a person, by the analyst with the cause it read, or not at all", () => {
    const reading = {
      qualification: "missing_data",
      confidence: 0.6,
      sources: [{ kind: "failure", reference: "step 1" }],
      text: "No order.",
      cause: "Empty database",
    } as const;
    const failed = { path: PATH, verdict: "failed", execution: "e1" } as const;
    assert.deepEqual(
      progressLines({
        campaign: CAMPAIGN,
        results: [
          { ...failed, title: "search", reading },
          { ...failed, title: "filter", qualifications: [{ qualification: "flaky_test", at: "2026-11-30T02:00:00.000Z" }] },
          { ...failed, title: "sort" },
        ],
      }).slice(1),
      [
        `failed  ${PATH} › search, execution e1; qualified as missing data by the analyst (Empty database)`,
        `failed  ${PATH} › filter, execution e1; qualified as flaky test`,
        `failed  ${PATH} › sort, execution e1; not qualified`,
      ],
    );
  });
});
