import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { TerminalEvent } from "@open-qa-stack/domain";
import { FailureAnalyst, type AnalystSession } from "../src/failure-analyst/failure-analyst.ts";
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
function analyst(calls: readonly Record<string, unknown>[][], last: TerminalEvent = END) {
  const tasks: Parameters<AnalystSession>[0][] = [];
  const answers: string[] = [];
  const reminders: (string | undefined)[] = [];
  const read = new FailureAnalyst(async (task) => {
    tasks.push(task);
    for (const readings of calls) {
      reminders.push(task.reminder());
      answers.push(String(await task.tools[0]!.execute({ readings })));
    }
    reminders.push(task.reminder());
    return last;
  });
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
    assert.deepEqual(answers, [
      "Still to read: apps/shop/tests/orders/filter.spec.ts › Filter.",
      "Every failed test is read. Answer with one word; call no more tools.",
    ]);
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
    assert.match(answers[0]!, /^apps\/shop\/tests\/orders\/search\.spec\.ts › Search an order: refused\. A reading rests on 1 to 5 sources/m);
    assert.match(answers[0]!, /^apps\/shop\/tests\/orders\/filter\.spec\.ts › Sort is no failed test of the run: name each by its path and its title/m);
    assert.deepEqual(
      readings.map(({ reading }) => reading),
      [
        {
          unavailable:
            'Its reading was refused: A reading rests on 1 to 5 sources, each { "kind": one of failure, history, code, knowledge, commit, "reference": 1 to 300 characters }: no reading without a source.',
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
