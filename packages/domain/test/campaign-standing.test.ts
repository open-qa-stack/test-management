import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { campaignResults, failureStanding, type Execution, type FailureReading } from "../src/index.ts";

const TEST = { path: "apps/shop/tests/orders.spec.ts", title: "Search an order" };
const READ: FailureReading = {
  qualification: "missing_data",
  confidence: 0.7,
  sources: [{ kind: "failure", reference: "step 1" }],
  text: "No order.",
  cause: "Empty database",
};

describe("how a failure of a campaign stands qualified", () => {
  it("comes with the result of its last run: the reading of the analyst and how people qualified it", () => {
    const execution = (id: string, ranAt: string, extra: object): Execution => ({
      id,
      origin: "campaign",
      ranAt,
      report: "",
      results: [{ ...TEST, project: "p", verdict: "failed", durationMs: 1, ...extra }],
    });
    const qualifications = [{ qualification: "flaky_test", at: "2026-11-30T02:00:00.000Z" }] as const;
    const [result] = campaignResults(
      [TEST],
      [execution("e1", "2026-11-30T01:00:00.000Z", {}), execution("e2", "2026-11-30T02:00:00.000Z", { reading: READ, qualifications })],
    );
    assert.deepEqual([result!.execution, result!.reading, result!.qualifications], ["e2", READ, qualifications]);
    assert.deepEqual(Object.keys(campaignResults([TEST], [execution("e1", "2026-11-30T01:00:00.000Z", {})])[0]!).sort(), [
      "execution",
      "path",
      "ranAt",
      "title",
      "verdict",
    ]);
  });

  it("is the last qualification of a person, or else the reading of the analyst, with the cause it read, and none without either", () => {
    const qualifications = [
      { qualification: "flaky_test", at: "2026-11-30T02:00:00.000Z" },
      { qualification: "probable_regression", at: "2026-11-30T03:00:00.000Z" },
    ] as const;
    assert.deepEqual(failureStanding({ reading: READ, qualifications }), { qualification: "probable_regression", byPerson: true, cause: "Empty database" });
    assert.deepEqual(failureStanding({ reading: READ }), { qualification: "missing_data", byPerson: false, cause: "Empty database" });
    const { cause: _cause, ...uncaused } = READ;
    assert.deepEqual(failureStanding({ reading: uncaused }), { qualification: "missing_data", byPerson: false });
    assert.deepEqual(failureStanding({ reading: { unavailable: "No model." }, qualifications }), { qualification: "probable_regression", byPerson: true });
    assert.equal(failureStanding({ reading: { unavailable: "No model." } }), undefined);
    assert.equal(failureStanding({}), undefined);
  });
});
