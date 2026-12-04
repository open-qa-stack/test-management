import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { capturedIn, executionViews } from "../src/index.ts";

/** A report of one test of the shop whose attempts kept the attachments given, the first attempt first, with two steps. */
function report(...attempts: readonly (readonly object[])[]): string {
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
                results: attempts.map((attachments) => ({ status: "passed", steps: [{ title: "1. Open" }, { title: "2. Search" }], attachments })),
              },
            ],
          },
        ],
      },
    ],
  });
}

describe("the tests of an execution in steps", () => {
  it("are read with the captures the report holds itself, which have no file yet", () => {
    const { views, held } = executionViews(
      report([
        { name: "1", contentType: "image/png", body: "b25l" },
        { name: "2", path: "/runs/two.png" },
        { name: "notes", body: "bm90ZXM=" },
        { name: "trace", path: "/runs/trace.zip" },
      ]),
    );
    assert.deepEqual(
      views.map(({ file, view }) => [file, view.steps.map((step) => step.capture?.path), view.details.trace]),
      [["shop/search.spec.ts", [undefined, "/runs/two.png"], "/runs/trace.zip"]],
    );
    assert.deepEqual(held, [{ test: 0, name: "1", contentType: "image/png", body: "b25l" }]);
    const kept = capturedIn(views[0]!.view, new Map([["1", "/runs/captures/0/1.png"]]));
    assert.deepEqual(
      kept.steps.map((step) => step.capture?.path),
      ["/runs/captures/0/1.png", "/runs/two.png"],
    );
  });

  it("keep the trace of the latest attempt that kept one, and none when no attempt did", () => {
    const traced = executionViews(report([{ name: "trace", path: "/runs/first.zip" }], [{ name: "trace", body: "eA==" }], []));
    assert.equal(traced.views[0]?.view.details.trace, "/runs/first.zip");
    assert.equal("trace" in executionViews(report([])).views[0]!.view.details, false);
    // A capture kept without a type is held as bytes of no known type.
    assert.deepEqual(executionViews(report([{ name: "1", body: "eA==" }])).held, [
      { test: 0, name: "1", contentType: "application/octet-stream", body: "eA==" },
    ]);
  });

  it("are none for a report that cannot be read", () => {
    assert.deepEqual(executionViews("not a report"), { views: [], held: [] });
  });
});
