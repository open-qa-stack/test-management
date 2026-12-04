import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import { readReport } from "../src/executions/report-reading.ts";

/** A report of one test of the shop whose three steps each attached a capture the report holds, of the types given. */
function report(...types: readonly (string | undefined)[]): string {
  return JSON.stringify({
    suites: [
      {
        title: "shop/search.spec.ts",
        file: "shop/search.spec.ts",
        specs: [
          {
            title: "Search an order",
            file: "shop/search.spec.ts",
            line: 3,
            tests: [
              {
                projectName: "shop",
                status: "expected",
                expectedStatus: "passed",
                results: [
                  {
                    status: "passed",
                    steps: types.map((_, at) => ({ title: `${at + 1}. Step` })),
                    attachments: types.map((contentType, at) => ({
                      name: String(at + 1),
                      ...(contentType === undefined ? {} : { contentType }),
                      body: "eA==",
                    })),
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
}

describe("the reading of the report of an execution", () => {
  it("writes the captures the report holds beside it, named after their step and their type", async () => {
    const repository = mkdtempSync(join(tmpdir(), "oqas-report-reading-"));
    const { steps, views } = await readReport({
      repository,
      report: ".oqas/runs/run-1/report.json",
      json: report("image/jpeg", "image/webp", undefined),
      blocks: [],
    });
    const folder = join(repository, ".oqas", "runs", "run-1", "captures", "0");
    assert.deepEqual(readdirSync(folder).sort(), ["1.jpg", "2.webp", "3"]);
    assert.deepEqual(
      views[0]?.view.steps.map((step) => step.capture?.path),
      [join(folder, "1.jpg"), join(folder, "2.webp"), join(folder, "3")],
    );
    assert.deepEqual(
      steps.map(({ title }) => title),
      ["1. Step", "2. Step", "3. Step"],
    );
  });

  it("reads nothing of a report that cannot be read", async () => {
    assert.deepEqual(await readReport({ repository: tmpdir(), report: "r.json", json: "", blocks: [] }), { steps: [], views: [] });
  });
});
