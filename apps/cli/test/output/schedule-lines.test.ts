import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { overviewLines } from "../../src/output/schedule-lines.ts";

describe("the lines of a schedule", () => {
  it("tell what it launched last, and why it launched nothing at its latest occurrence", () => {
    assert.deepEqual(
      overviewLines({
        id: "s1",
        name: "Nightly",
        timing: { time: "03:12" },
        active: true,
        createdAt: "2026-11-30T00:00:00.000Z",
        next: "2026-12-01T02:12:00.000Z",
        last: { at: "2026-11-30T02:12:00.000Z", refusal: "A session runs its tests." },
        lastExecution: { id: "e1", ranAt: "2026-11-29T02:12:05.000Z", failed: 1, total: 3 },
      }),
      [
        "s1  Nightly  every day 03:12  every test  active, next at 2026-12-01T02:12:00.000Z",
        "  launched nothing at 2026-11-30T02:12:00.000Z: A session runs its tests.",
        "  latest execution e1 at 2026-11-29T02:12:05.000Z: 1 of 3 tests failed",
      ],
    );
  });
});
