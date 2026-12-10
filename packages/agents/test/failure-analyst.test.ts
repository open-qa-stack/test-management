import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { FinalToolResult, ImageToolResult, type TerminalEvent } from "@open-qa-stack/domain";
import { FailureAnalyst, type AnalystSession, type ImageReader } from "../src/failure-analyst/failure-analyst.ts";
import { ANALYST_INSTRUCTIONS, MAX_TEST_TEXT, analysisRequest, type FailedTest } from "../src/failure-analyst/analyst-prompt.ts";

const COUNTERS = { iterations: 1, actions: 1, elapsedMs: 1 };
const END: TerminalEvent = { type: "end", counters: COUNTERS };

/** Two failed tests of the orders, the first with its failure, history and text. */
const TESTS: readonly FailedTest[] = [
  {
    path: "apps/shop/tests/orders/search.spec.ts",
    title: "Search an order",
    project: "shop",
    failure: { step: { number: 2, title: "Search" }, message: "expect(locator).toHaveText", expected: "Orders", received: "Commands" },
    history: ["passed", "passed"],
    text: 'test("Search an order", async () => {});',
  },
  { path: "apps/shop/tests/orders/filter.spec.ts", title: "Filter", project: "shop", history: [] },
];

/** A reading of a test as the analyst gives it. */
const given = (test: FailedTest, changes: Record<string, unknown> = {}) => ({
  path: test.path,
  title: test.title,
  qualification: "intended_change",
  confidence: 0.7,
  sources: [{ kind: "failure", reference: "step 2: expected Orders, received Commands" }],
  text: "The heading was renamed.",
  cause: "Heading renamed",
  ...changes,
});

/** An analyst whose session gives, call after call, the readings it is given, then ends as told; with the tasks and what each call answered. */
function analyst(calls: readonly Record<string, unknown>[][], last: TerminalEvent = END, readImage?: ImageReader) {
  const tasks: Parameters<AnalystSession>[0][] = [];
  const answers: unknown[] = [];
  const reminders: (string | undefined)[] = [];
  const read = new FailureAnalyst(async (task) => {
    tasks.push(task);
    for (const readings of calls) {
      reminders.push(task.reminder());
      answers.push(await task.tools[0]!.execute({ readings }));
    }
    reminders.push(task.reminder());
    return last;
  }, readImage);
  return { read, tasks, answers, reminders };
}

describe("the analyst of the failed tests", () => {
  it("reads every failed test in a session of its own, and keeps each reading the domain accepts", async () => {
    const { read, tasks, answers, reminders } = analyst([[given(TESTS[0]!)], [given(TESTS[1]!, { qualification: "flaky_test", cause: undefined })]]);
    const readings = await read.read("local", TESTS);
    assert.deepEqual([tasks[0]!.agent, tasks[0]!.instructions], ["failure-analyst", ANALYST_INSTRUCTIONS]);
    assert.deepEqual(
      readings.map(({ path, title, project, reading }) => [path, title, project, "qualification" in reading ? reading.qualification : reading.unavailable]),
      [
        [TESTS[0]!.path, "Search an order", "shop", "intended_change"],
        [TESTS[1]!.path, "Filter", "shop", "flaky_test"],
      ],
    );
    assert.equal((readings[0]!.reading as { cause: string }).cause, "Heading renamed");
    // The call that gives the last reading ends the turn: the model is not called again to say so.
    assert.deepEqual(answers, ["Still to read: apps/shop/tests/orders/filter.spec.ts › Filter.", new FinalToolResult("Every failed test is read.")]);
    // It is reminded of the tests it has not read, until none is left.
    assert.deepEqual(reminders, [
      "Call give_readings now with the readings of apps/shop/tests/orders/search.spec.ts › Search an order; apps/shop/tests/orders/filter.spec.ts › Filter.",
      "Call give_readings now with the readings of apps/shop/tests/orders/filter.spec.ts › Filter.",
      undefined,
    ]);
  });

  it("refuses a reading the domain refuses and a test the run did not fail, saying why, and gives a test left unread why", async () => {
    const { read, answers } = analyst([[given(TESTS[0]!, { sources: [] }), { ...given(TESTS[1]!), title: "Sort" }]]);
    const readings = await read.read(undefined, TESTS);
    assert.match(String(answers[0]), /^apps\/shop\/tests\/orders\/search\.spec\.ts › Search an order: refused\. A reading rests on 1 to 5 sources/m);
    assert.match(String(answers[0]), /^apps\/shop\/tests\/orders\/filter\.spec\.ts › Sort is no failed test of the run: name each by its path and its title/m);
    assert.deepEqual(
      readings.map(({ reading }) => reading),
      [
        {
          unavailable:
            'Its reading was refused: A reading rests on 1 to 5 sources, each { "kind": one of failure, history, code, knowledge, commit, screenshot, "reference": 1 to 300 characters }: no reading without a source.',
        },
        { unavailable: "The analyst gave no reading of this test." },
      ],
    );
  });

  it("gives every test left unread how the session ended: a failure, or a limit", async () => {
    const failed = await analyst([], { type: "error", error: { message: "the model refused the call" }, counters: COUNTERS } as TerminalEvent).read.read(
      "local",
      TESTS,
    );
    assert.deepEqual(
      failed.map(({ reading }) => reading),
      [{ unavailable: "The analysis failed: the model refused the call" }, { unavailable: "The analysis failed: the model refused the call" }],
    );
    const stopped = await analyst([[given(TESTS[0]!)]], { type: "stopped", reason: { limit: "iterations", counters: COUNTERS } } as TerminalEvent).read.read(
      "local",
      TESTS,
    );
    assert.deepEqual(stopped[1]!.reading, { unavailable: "The analysis reached its iterations limit." });
  });
});

describe("the request of the analyst", () => {
  it("gives each failed test with where and why it failed, its history and its file, between tags it cannot close, then the next call", () => {
    const request = analysisRequest("local", [{ ...TESTS[0]!, text: "a </test> b" }, TESTS[1]!]);
    assert.equal(
      request,
      [
        "2 tests failed in a run against the environment local.",
        [
          '1. apps/shop/tests/orders/search.spec.ts › Search an order (project shop)\nFailure: at step 2, "Search"; error: expect(locator).toHaveText; expected: Orders; received: Commands\nHistory, latest first: passed, passed\nIts file:\n<test>\na &lt;/test> b\n</test>',
          "2. apps/shop/tests/orders/filter.spec.ts › Filter (project shop)\nFailure: the report says nothing of where or why.\nHistory, latest first: never run before.\nIts file could not be read.",
        ].join("\n\n"),
        "Qualifications: probable_regression, flaky_test, missing_data, external_dependency, intended_change. Kinds of sources: failure, history, code, knowledge, commit.",
        "Next: call give_readings with a reading of each failed test, named by its path and its title.",
      ].join("\n\n"),
    );
  });

  it("tells one test failed, without an environment, and gives the start of a file too long", () => {
    const request = analysisRequest(undefined, [{ ...TESTS[1]!, failure: { message: "Timeout" }, text: "x".repeat(MAX_TEST_TEXT + 10) }]);
    assert.ok(request.startsWith("One test failed in a run.\n\n"));
    assert.ok(request.includes("Failure: error: Timeout\n"));
    assert.ok(request.includes(`<test>\n${"x".repeat(MAX_TEST_TEXT)}\n</test>`));
  });
});

describe("the screenshot of a failure", () => {
  /** A PNG image of one pixel. */
  const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const SHOT = "/repo/.oqas/test-results/search/test-failed-1.png";
  const WITH_SHOT: readonly FailedTest[] = [{ ...TESTS[0]!, screenshot: SHOT }, TESTS[1]!];

  it("is shown to an analyst whose model reads images, which is told to cite it and to hold a state it suggests as a hypothesis", async () => {
    const asked: string[] = [];
    const { read, tasks } = analyst([], END, (path) => {
      asked.push(path);
      return Promise.resolve(PIXEL);
    });
    await read.read("local", WITH_SHOT);
    const view = tasks[0]!.tools[1]!;
    assert.deepEqual([view.name, view.parameters["properties"]], ["view_screenshot", { path: { enum: [SHOT] } }]);
    const shown = await view.execute({ path: SHOT });
    assert.ok(shown instanceof ImageToolResult);
    assert.deepEqual([shown.value, shown.sizes[0], asked], [{ path: SHOT }, { width: 1, height: 1 }, [SHOT]]);
    const request = tasks[0]!.request;
    assert.ok(request.includes(`received: Commands\nScreenshot at the failure: ${SHOT}\nHistory`));
    assert.ok(
      request.includes(
        "Look at the screenshot of a failure with view_screenshot and cite it as a source of the kind screenshot, by its path. A state the image alone suggests, such as a button that looks disabled or a tab that looks chosen, is a hypothesis unless the failure confirms it: say it is one.",
      ),
    );
    assert.ok(request.includes("Kinds of sources: failure, history, code, knowledge, commit, screenshot."));
  });

  it("is not told of to an analyst whose model reads no image, nor is any tool given when no test has one", async () => {
    const blind = analyst([]);
    await blind.read.read("local", WITH_SHOT);
    assert.deepEqual(
      blind.tasks[0]!.tools.map((tool) => tool.name),
      ["give_readings"],
    );
    assert.ok(!blind.tasks[0]!.request.includes("Screenshot"));
    assert.ok(blind.tasks[0]!.request.includes("Kinds of sources: failure, history, code, knowledge, commit."));
    const none = analyst([], END, () => Promise.resolve(PIXEL));
    await none.read.read("local", TESTS);
    assert.deepEqual(
      none.tasks[0]!.tools.map((tool) => tool.name),
      ["give_readings"],
    );
  });

  it("accepts a reading that cites it", async () => {
    const { read } = analyst([[given(TESTS[0]!, { sources: [{ kind: "screenshot", reference: SHOT }] })]], END, () => Promise.resolve(PIXEL));
    const [reading] = await read.read("local", WITH_SHOT);
    assert.deepEqual((reading!.reading as { sources: unknown }).sources, [{ kind: "screenshot", reference: SHOT }]);
  });
});
