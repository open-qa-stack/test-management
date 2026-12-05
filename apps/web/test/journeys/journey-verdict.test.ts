import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { journeyEnvironment, journeyVerdict, shownAddresses } from "../../src/journeys/journey-verdict.ts";
import { JOURNEY, NEVER_RUN } from "./journey-fixture.ts";

const AT = "2026-12-05T10:00:00.000Z";
const NEVER = NEVER_RUN;

describe("the verdict of a journey", () => {
  it("is that of its latest passage, or not run before one", () => {
    assert.equal(journeyVerdict(JOURNEY, {}), "failed");
    for (const [status, verdict] of [
      ["expected", "passed"],
      ["flaky", "passed"],
      ["skipped", "not_run"],
    ] as const)
      assert.equal(journeyVerdict({ ...JOURNEY, passage: { ...JOURNEY.passage!, status } }, {}), verdict);
    assert.equal(journeyVerdict(NEVER, {}), "not_run");
  });

  it("is blocked when an application it goes through does not answer, which is no defect of the journey; not while it is asked", () => {
    const answers = { check: { state: "answers", url: "http://localhost:3000", status: 200 }, at: AT } as const;
    assert.equal(journeyVerdict(JOURNEY, { "http://localhost:3000": answers, "http://localhost:3010": { at: AT } }), "failed");
    assert.equal(
      journeyVerdict(JOURNEY, {
        "http://localhost:3000": answers,
        "http://localhost:3010": { check: { state: "refused", url: "http://localhost:3010" }, at: AT },
      }),
      "blocked",
    );
  });
});

describe("the environment a journey is shown on", () => {
  it("is that of its latest passage, else the first its applications have an address in, with the address of each there", () => {
    assert.equal(journeyEnvironment(JOURNEY), "local");
    assert.deepEqual(
      [...shownAddresses(JOURNEY)],
      [
        ["customer-self-service", "http://localhost:3000"],
        ["policy-management", "http://localhost:3010"],
      ],
    );
    const elsewhere = { ...JOURNEY, passage: { ...JOURNEY.passage!, environment: "staging" } };
    assert.deepEqual([...shownAddresses(elsewhere)], [["customer-self-service", "https://staging.example.com"]]);
    const { environment: _environment, ...untold } = JOURNEY.passage!;
    assert.equal(journeyEnvironment({ ...JOURNEY, passage: untold }), "local");
    assert.equal(journeyEnvironment({ ...NEVER, applications: [] }), undefined);
  });
});
