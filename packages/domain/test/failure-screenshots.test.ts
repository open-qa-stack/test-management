import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { failureScreenshots } from "../src/index.ts";

/** An attachment of an attempt. */
const attachment = (name: string, contentType: string | undefined, path?: string) => ({
  name,
  ...(contentType === undefined ? {} : { contentType }),
  ...(path === undefined ? {} : { path }),
});

/** A test of the shop, with the attachments of each of its attempts. */
const test = (status: string, ...attempts: (readonly ReturnType<typeof attachment>[] | undefined)[]) => ({
  projectName: "shop",
  status,
  expectedStatus: "passed",
  results: attempts.map((attachments) => ({ status: "failed", ...(attachments === undefined ? {} : { attachments }) })),
});

const spec = (title: string, line: number, tested: ReturnType<typeof test>) => ({ title, file: "orders/search.spec.ts", line, tests: [tested] });

const REPORT = JSON.stringify({
  suites: [
    {
      title: "orders/search.spec.ts",
      file: "orders/search.spec.ts",
      specs: [
        spec(
          "Search an order",
          3,
          test(
            "unexpected",
            [attachment("screenshot", "image/png", "/run/a-1.png")],
            [attachment("screenshot", "image/png", "/run/a-2.png"), attachment("trace", "application/zip", "/run/t.zip")],
          ),
        ),
        spec("Filter by date", 9, test("unexpected", [attachment("screenshot", "image/png", "/run/b-1.png")], undefined)),
        spec("Filter by state", 14, test("flaky", [attachment("screenshot", "image/png", "/run/c.png")])),
        spec(
          "Filter by shop",
          19,
          test("unexpected", [
            attachment("screenshot", "image/png"),
            attachment("screenshot", "image/jpeg", "/run/d.jpg"),
            attachment("capture", "image/png", "/run/d.png"),
          ]),
        ),
        spec("Filter by price", 24, test("unexpected", [attachment("screenshot", undefined, "/run/e.png")])),
        spec("Sort", 29, test("unexpected")),
      ],
    },
  ],
});

describe("the screenshots of the failed tests of a report", () => {
  it("gives the PNG image named screenshot of the last attempt of each failed test, named as an execution names it", () => {
    assert.deepEqual(failureScreenshots(REPORT, "apps"), [
      { path: "apps/orders/search.spec.ts", title: "Search an order", project: "shop", screenshot: "/run/a-2.png" },
    ]);
  });

  it("gives none for a text that is no report", () => {
    assert.deepEqual(failureScreenshots("not json", "apps"), []);
  });
});
