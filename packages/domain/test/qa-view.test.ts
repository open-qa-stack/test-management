import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { qaViews, type JsonAttachment, type JsonResult, type QaView } from "../src/index.ts";

/** A report of one test of the shop, its last attempt the one given, after an attempt that failed at once. */
function report(result: JsonResult, status = "expected"): string {
  return JSON.stringify({
    suites: [
      {
        title: "orders/search.spec.ts",
        file: "orders/search.spec.ts",
        specs: [
          {
            title: "Search an order",
            file: "orders/search.spec.ts",
            line: 3,
            tests: [{ projectName: "shop", status, expectedStatus: "passed", results: [{ status: "failed", steps: [] }, result] }],
          },
        ],
      },
    ],
  });
}

/** The one view of a report. */
function viewOf(json: string, blocks: Parameters<typeof qaViews>[1] = []): QaView {
  const read = qaViews(json, blocks);
  assert.ok("views" in read);
  return read.views[0]!;
}

const step = (title: string, extra: object = {}) => ({ title, duration: 10, ...extra });
const capture = (name: string) => ({ name, contentType: "image/png", body: "iVBOR" });

describe("a test of a report read in steps", () => {
  it("tells, at every depth, the step of a block given by its title and the one that checks a relay, and no other", () => {
    const blocks = [{ application: "shop", name: "askQuote", title: "Ask for a quote" }];
    const view = viewOf(
      report({
        status: "failed",
        steps: [
          step("1. Ask for a quote", { steps: [step("Ask for a quote", { steps: [step("Fill the form")] })] }),
          step("2. Answer the quote", { steps: [step("Relay from shop to desk", { error: { message: "Timeout" } })], error: { message: "Timeout" } }),
        ],
      }),
      blocks,
    );
    const [ask, answer] = view.steps;
    assert.deepEqual(
      [ask!.role, ask!.steps[0]!.role, ask!.steps[0]!.steps[0]!.role],
      [undefined, { kind: "block", application: "shop", name: "askQuote" }, undefined],
    );
    assert.deepEqual([answer!.steps[0]!.role, answer!.steps[0]!.state], [{ kind: "relay", from: "shop", to: "desk" }, "failed"]);
    assert.equal(viewOf(report({ status: "passed", steps: [step("Ask for a quote")] })).steps[0]!.role, undefined);
  });

  it("numbers each step the test calls in the order of the report, with its exact title, its state and its duration", () => {
    const titles = Array.from({ length: 7 }, (_, at) => `${at + 1}. Do the step ${at + 1}`);
    const view = viewOf(report({ status: "passed", steps: titles.map((title) => step(title)), attachments: titles.map((_, at) => capture(String(at + 1))) }));
    assert.equal(view.id, "shop › orders/search.spec.ts:3 › Search an order");
    assert.deepEqual(
      view.steps.map(({ number, title, state, duration }) => [number, title, state, duration]),
      titles.map((title, at) => [at + 1, title, "passed", 10]),
    );
    assert.deepEqual([view.failedStep, view.uncaptured, view.expected], [undefined, [], undefined]);
    assert.deepEqual(view.steps[2]!.capture, { name: "3", contentType: "image/png" });
  });

  it("names the first step that failed, holds the steps a step holds without numbering them, and says which steps have no capture", () => {
    const view = viewOf(
      report(
        {
          status: "failed",
          steps: [
            // A step the report gives no duration of took none it measured.
            step("1. Open the orders", { steps: [step("Fill the search"), { title: "Press Enter" }] }),
            step("2. Read the order", { error: { message: "Error: the order" } }),
            step("3. Close it", { error: { message: "Error: later" } }),
          ],
          attachments: [capture("1"), { name: "2", path: "/runs/2.png" }, { name: "screenshot", contentType: "image/png", path: "/runs/end.png" }],
        },
        "unexpected",
      ),
    );
    assert.deepEqual([view.status, view.failedStep, view.uncaptured], ["unexpected", 2, [3]]);
    assert.deepEqual(
      view.steps[0]!.steps.map(({ number, title, duration }) => [number, title, duration]),
      [
        [undefined, "Fill the search", 10],
        [undefined, "Press Enter", 0],
      ],
    );
    assert.deepEqual(view.steps[1]!.capture, { name: "2", contentType: "application/octet-stream", path: "/runs/2.png" });
    assert.deepEqual(view.details.screenshots, ["/runs/end.png"]);
  });

  it("shows at the step that failed, with no capture of its own, the page the runner captured at the failure", () => {
    const at = (attachments: readonly JsonAttachment[]) =>
      viewOf(
        report(
          {
            status: "failed",
            steps: [step("1. Open the orders"), step("2. Read the order", { error: { message: "Error: the order" } })],
            attachments: [capture("1"), ...attachments],
          },
          "unexpected",
        ),
      );
    const failure = { name: "screenshot", contentType: "image/png", path: "/runs/test-failed-1.png" };
    const view = at([failure]);
    assert.deepEqual([view.steps[1]!.capture, view.uncaptured], [{ name: "screenshot", contentType: "image/png", path: "/runs/test-failed-1.png" }, []]);
    // A capture of its own comes first; what is no image, or no capture at the failure, is none.
    assert.equal(at([failure, capture("2")]).steps[1]!.capture?.name, "2");
    assert.deepEqual(at([{ ...failure, contentType: "text/plain" }]).uncaptured, [2]);
    assert.deepEqual(at([{ name: "screenshot", path: "/runs/test-failed-1.png" }]).uncaptured, [2]);
    assert.deepEqual(at([]).uncaptured, [2]);
  });

  it("gives what the failed assertion expected and received when its message says both, and its whole message in the details", () => {
    const told = 'Error: \u001b[2mexpect(\u001b[22mlocator).toHaveText()\n\nExpected string: \u001b[32m"Lena Brook"\u001b[39m\nReceived string: "Mira Veldane"';
    const view = viewOf(
      report({
        status: "failed",
        errors: [{ message: told, stack: "Error: \u001b[2mat\u001b[22m search.spec.ts:9" }],
        stdout: [{ text: "searching\n" }, "found\n", {}],
        stderr: [{ text: "warned\n" }],
        attachments: [
          { name: "trace", contentType: "application/zip", path: "/runs/trace.zip" },
          { name: "error-context", contentType: "text/markdown", path: "/runs/error-context.md" },
        ],
      }),
    );
    assert.deepEqual([view.expected, view.received], ['"Lena Brook"', '"Mira Veldane"']);
    assert.deepEqual(view.details, {
      error: 'Error: expect(locator).toHaveText()\n\nExpected string: "Lena Brook"\nReceived string: "Mira Veldane"',
      stack: "Error: at search.spec.ts:9",
      stdout: ["searching\n", "found\n"],
      stderr: ["warned\n"],
      trace: "/runs/trace.zip",
      errorContext: "/runs/error-context.md",
      screenshots: [],
    });
    // A message that does not say what it received gives neither value: nothing is made up.
    const visible = viewOf(
      report({ status: "failed", errors: [{ message: "Error: expect(locator).toBeVisible() failed\n\nExpected: visible\nError: element(s) not found" }] }),
    );
    assert.deepEqual(
      [visible.expected, visible.received, visible.details.error?.startsWith("Error: expect(locator).toBeVisible()")],
      [undefined, undefined, true],
    );
  });

  it("tells the error the test failed on first when a step it runs whatever came before failed too, which the runner tells alone", () => {
    const first = 'Error: expect(locator).toHaveText()\n\nExpected string: "Saved"\nReceived string: "Refused"';
    const later = 'Error: expect(locator).toHaveText()\n\nExpected string: "clean"\nReceived string: "dirty"\n\n> 6 | await';
    const told = (steps: JsonResult["steps"], errors: JsonResult["errors"]) =>
      viewOf(report({ status: "failed", steps: steps!, errors: errors! }, "unexpected"));
    const failed = [step("1. Save", { error: { message: first, stack: "Error: save" } }), step("2. Restore", { error: { message: later.split("\n\n>")[0]! } })];
    const view = told(failed, [{ message: later, stack: "Error: restore" }]);
    assert.deepEqual([view.failedStep, view.expected, view.received, view.details.stack], [1, '"Saved"', '"Refused"', "Error: save"]);
    // The runner adds the code around an error it tells: that of the step is the same one.
    assert.equal(told(failed, [{ message: `${first}\n\n> 4 | await` }]).details.error, `${first}\n\n> 4 | await`);
    // A step cut by a timeout says nothing, and an error a test caught is none of its attempt.
    assert.equal(told([step("1. Wait", { error: { message: "" } })], [{ message: "Test timeout" }]).details.error, "Test timeout");
    assert.equal(told([step("1. Wait", { error: {} })], [{}]).details.error, undefined);
    assert.equal(told(failed, []).details.error, undefined);
  });

  it("has no step for a test that made no attempt", () => {
    const json = JSON.stringify({
      suites: [
        {
          title: "a",
          specs: [{ title: "t", file: "a.spec.ts", line: 1, tests: [{ projectName: "p", status: "skipped", expectedStatus: "skipped", results: [] }] }],
        },
      ],
    });
    assert.deepEqual(viewOf(json), {
      id: "p › a.spec.ts:1 › a › t",
      status: "skipped",
      steps: [],
      uncaptured: [],
      details: { stdout: [], stderr: [], screenshots: [] },
    });
  });
});

describe("a report that cannot be read in steps", () => {
  it("says why, empty or of another form, and holds no test", () => {
    assert.deepEqual(
      [qaViews(""), qaViews("  \n"), qaViews('{"suites": '), qaViews('{"tests": []}'), qaViews("null")],
      [
        { unavailable: "The report is empty." },
        { unavailable: "The report is empty." },
        { unavailable: "The report is no JSON of the Playwright reporter." },
        { unavailable: "The report is no JSON of the Playwright reporter." },
        { unavailable: "The report is no JSON of the Playwright reporter." },
      ],
    );
  });
});

describe("a step of a test of an API", () => {
  it("tells what it exchanged with the API, as the test attached it under its number, in place of a capture", () => {
    const told = (exchange: unknown) => ({ name: "1", contentType: "application/json", body: Buffer.from(JSON.stringify(exchange)).toString("base64") });
    const read = (attachment: JsonAttachment) =>
      viewOf(report({ status: "passed", steps: [step("1. List the customers")], attachments: [attachment] })).steps[0]!;
    const listed = { method: "GET", url: "http://ledger.test/api/customers", status: 200, body: { items: [{ name: "Ada" }] } };
    assert.deepEqual(read(told(listed)).exchange, listed);
    assert.equal(read(told(listed)).capture, undefined);
    // An answer without a body tells none.
    assert.deepEqual(read(told({ method: "DELETE", url: "http://ledger.test/api/customers/c1", status: 204 })).exchange, {
      method: "DELETE",
      url: "http://ledger.test/api/customers/c1",
      status: 204,
    });
    // A JSON that tells no exchange, one that cannot be read, or one the report does not hold, is a capture as any other attachment.
    for (const attachment of [
      told({ method: "GET" }),
      { name: "1", contentType: "application/json", body: "not json" },
      { name: "1", contentType: "application/json", path: "/runs/1.json" },
    ]) {
      const kept = read(attachment);
      assert.deepEqual([kept.exchange, kept.capture?.contentType], [undefined, "application/json"]);
    }
  });
});
