import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import {
  MODEL,
  BRANCH,
  PASSWORD,
  git,
  repository,
  spec,
  type Call,
  IDS,
  OPEN,
  run,
  close,
  valid,
  replies,
  look,
  broken,
  design,
  messages,
  told,
  stateOf,
  planOf,
  specsOf,
  write,
  SKELETON_REFUSED,
} from "./designer-support.ts";
import { interruptedScenarios } from "../src/designer/existing-tests.ts";

describe("the trace of a design", () => {
  const lines = (path: string) =>
    readFileSync(path, "utf8")
      .trim()
      .split("\n")
      .map(
        (line) =>
          JSON.parse(line) as { phase: string; actor: string; event: { type: string; outcome?: string; tool?: string; text?: string; message?: string } },
      );

  it("holds the request, each call of the agent with its result, the journal, and ends as done", async () => {
    const seen: string[] = [];
    const { outcome } = await design(replies(valid(3)), { observe: (line) => seen.push(line.event.type) });
    const trace = lines(outcome.tracePath!);
    // One phase for the session that plans, then one for the session of each scenario, each with what it asked of the model.
    const of = (type: string) => trace.filter((line) => line.actor === "harness" && line.event.type === type);
    assert.deepEqual(
      of("started").map((line) => line.phase),
      ["plan", "write", "write", "write"],
    );
    assert.deepEqual(
      of("finished").map((line) => [line.phase, line.event.outcome]),
      [
        ["plan", "done"],
        ["write", "done"],
        ["write", "done"],
        ["write", "done"],
      ],
    );
    assert.deepEqual(
      of("usage").map((line) => [line.phase, (line.event as { requests?: number }).requests]),
      // The call that closes a scenario ends its session: the model is not called again to say so.
      [
        ["plan", 3],
        ["write", 2],
        ["write", 2],
        ["write", 2],
      ],
    );
    assert.equal(trace[0]!.event.type, "started");
    assert.deepEqual(
      of("message").map((line) => line.event.text!.split("\n")[0]),
      ["Plan Playwright tests for the environment local.", ...IDS.map(() => "Write the test of this scenario for the environment local.")],
    );
    // The journal is traced in the phase it was written in.
    assert.deepEqual(
      trace
        .filter((line) => line.event.type === "journal" && /^The (plan was accepted|scenario list-orders was opened)/.test(line.event.message!))
        .map((line) => line.phase),
      ["plan", "write"],
    );
    assert.deepEqual(
      trace.filter((line) => line.actor === "agent" && line.event.type === "tool-call").map((line) => line.event.tool),
      ["shop_goto", "propose_plan", ...IDS.flatMap(() => ["run_test", "propose_test"])],
    );
    assert.ok(
      trace.some(
        (line) =>
          line.event.type === "journal" &&
          line.event.message === "The scenario list-orders was closed: passed; its test is apps/shop/tests/orders/listing/list-orders.spec.ts.",
      ),
    );
    assert.equal(seen.length, trace.length);
    assert.ok(!readFileSync(outcome.tracePath!, "utf8").includes(PASSWORD));
  });

  it("ends a phase as truncated when a limit cut its session, as failed when the session did not give what it was for, and is not opened without a session", async () => {
    const late = (id: string) => run(spec("late"), id);
    // The session of the third scenario runs its test again and again, and never closes it: the limit cuts it.
    const cut = await design(replies([...valid(2), [late("l1")], [late("l2")], [late("l3")], [late("l4")], [late("l5")]]), {
      limits: { maxIterations: 4, maxMinutes: 10, maxActions: 200 },
    });
    const outcomes = (path: string) =>
      lines(path)
        .filter((line) => line.event.type === "finished")
        .map((line) => line.event.outcome);
    assert.deepEqual(outcomes(cut.outcome.tracePath!), ["done", "done", "done", "truncated"]);
    assert.deepEqual([cut.outcome.ok, cut.outcome.stoppedBy], [false, "iterations"]);
    // The session of a scenario the agent left open did not give its test.
    const few = await design(replies(valid(2)));
    assert.deepEqual(outcomes(few.outcome.tracePath!), ["done", "done", "done", "failed"]);
    const none = await design(replies([]), { plan: false });
    assert.deepEqual(outcomes(none.outcome.tracePath!), ["failed"]);
    const dirty = repository();
    writeFileSync(join(dirty, "specs", "orders.md"), "changed\n");
    const stopped = await design(replies(valid(3)), { root: dirty });
    assert.equal(stopped.outcome.tracePath, undefined);
    assert.ok(!existsSync(join(dirty, ".oqas", "traces")));
  });
});

describe("a design a limit of the autonomy stopped", () => {
  const LIMITS = { maxIterations: 4, maxMinutes: 10, maxActions: 200 };

  it("keeps its plan and the test it closed, on its branch, and names the limit", async () => {
    // The plan is accepted, the first test kept, the second run but not closed when its session reaches its fourth model call.
    const { outcome, root } = await design(replies([...valid(1), [run(spec("place-order"), "r-place-order")], [look("l1")], [look("l2")], [look("l3")]]), {
      limits: LIMITS,
      brief: "Test the orders.",
    });
    assert.deepEqual([outcome.ok, outcome.stoppedBy, outcome.branch], [false, "iterations", BRANCH]);
    assert.deepEqual(specsOf(root), ["apps/shop/tests/orders/listing/list-orders.spec.ts"]);
    const state = stateOf(outcome);
    assert.deepEqual([planOf(outcome).scenarios.map((scenario) => scenario.id), state.tests.map((test) => test.scenario)], [IDS, ["list-orders"]]);
    assert.deepEqual([state.brief, planOf(outcome).brief], ["Test the orders.", "Test the orders."]);
  });

  it("is gone on with by the next design on its branch: the scenarios it left are written from its plan, which is not made again", async () => {
    const stopped = await design(replies([...valid(1), [run(spec("place-order"), "r-place-order")], [look("l1")], [look("l2")], [look("l3")]]), {
      limits: LIMITS,
    });
    assert.equal(stopped.outcome.stoppedBy, "iterations");
    // No session plans: the first turns are those of the scenarios the stopped design did not close.
    const { outcome, server } = await design(replies([...write("place-order"), ...write("follow-order")]), {
      root: stopped.root,
      plan: false,
      branch: null,
      continued: BRANCH,
    });
    assert.equal(outcome.ok, true, messages(outcome));
    assert.deepEqual(
      outcome.tests.map((test) => test.scenario),
      ["place-order", "follow-order"],
    );
    assert.match(
      messages(outcome),
      new RegExp(
        `The design a limit stopped on ${BRANCH} is gone on with: the scenarios its plan, as it was accepted, leaves without a test are written now, without planning again: place-order, follow-order\\.`,
      ),
    );
    assert.ok(!JSON.stringify(server.requests.map((request) => request.body)).includes("propose_plan"));
    assert.deepEqual(specsOf(stopped.root).length, 3);
    // Once every scenario has its test, the next design on the branch plans again.
    const again = await design(replies([[OPEN]]), { root: stopped.root, branch: null, continued: BRANCH });
    assert.doesNotMatch(messages(again.outcome), /is gone on with/);
  });

  it("plans again a design another branch, another kind of pass or page objects never committed leave", async () => {
    const stopped = await design(replies([[run(spec("list-orders"), "r1")], [look("l1")], [look("l2")], [look("l3")]]), { limits: LIMITS });
    assert.deepEqual(stopped.outcome.tests, []);
    // Without page objects, the plan of a design that wrote no test is still gone on with, but only on its own branch and by a pass of its kind.
    const pass = { api: false, visual: false, levels: ["functional"], pageObjects: false };
    const left = (changes: Partial<typeof pass>, branch = stateOf(stopped.outcome).branch) =>
      interruptedScenarios(stopped.root, ".oqas", branch, { ...pass, ...changes }).then((scenarios) => scenarios.map((scenario) => scenario.id));
    assert.deepEqual(await left({}), IDS);
    assert.deepEqual(await left({}, "another"), []);
    assert.deepEqual(await left({ api: true }), []);
    assert.deepEqual(await left({ visual: true }), []);
    assert.deepEqual(await left({ levels: ["smoke"] }), []);
    assert.deepEqual(await left({ pageObjects: true }), []);
    assert.deepEqual(await interruptedScenarios(repository(), ".oqas", BRANCH, pass), []);
    // A state whose plan and tests cannot be read leaves nothing to go on with.
    writeFileSync(stopped.outcome.statePath!, JSON.stringify({ ...stateOf(stopped.outcome), plan: undefined, tests: undefined }));
    assert.deepEqual(await left({}), []);
  });

  it("keeps a plan accepted without a test, with no branch, and commits nothing", async () => {
    const { outcome, root } = await design(replies([[run(spec("list-orders"), "r1")], [look("l1")], [look("l2")], [look("l3")]]), { limits: LIMITS });
    assert.deepEqual([outcome.stoppedBy, outcome.branch, outcome.tests], ["iterations", undefined, []]);
    assert.match(
      messages(outcome),
      /The design state was written to \S+\.json, and its plan to \S+\.plan\.md; no new test was written, and nothing was committed\./,
    );
    assert.equal(git(root, "branch", "--list", BRANCH), "");
  });

  it("names the limit that stops it before its plan, and writes nothing", async () => {
    const { outcome, root } = await design(replies([[OPEN]]), { plan: false, limits: { maxIterations: 1, maxMinutes: 10, maxActions: 200 } });
    assert.deepEqual([outcome.ok, outcome.stoppedBy, outcome.statePath], [false, "iterations", undefined]);
    assert.ok(!existsSync(join(root, ".oqas", "designs")));
  });
});

describe("the levels of the pyramid of tests a plan is asked for", () => {
  it("are those the caller names, or smoke, functional and business, told to the agent that plans", async () => {
    const { outcome, server } = await design(replies(valid(3)), { levels: ["functional", "cross-application"] });
    assert.equal(outcome.ok, true, messages(outcome));
    assert.match(JSON.stringify(server.requests[0]!.body), /Levels of the pyramid of tests asked: functional, cross-application\./);
    const usual = await design(replies(valid(3)), { levels: "default" });
    assert.match(JSON.stringify(usual.server.requests[0]!.body), /Levels of the pyramid of tests asked: smoke, functional, business\./);
  });
});

describe("the count of the harness — each scenario of a plan is accounted for", () => {
  const givenUp = (id: string): Call => ({ id, name: "propose_test", arguments: { unfeasible: { reason: "The shop offers no way to follow an order." } } });

  it("succeeds with a scenario the agent that writes gave up with its reason, says so, and counts no test for it", async () => {
    const turns = [...valid(2), [run(broken("follow-order"), "r-follow-order")], [givenUp("g1")], [givenUp("g2")]];
    const { outcome } = await design(replies(turns));
    assert.equal(outcome.ok, true, messages(outcome));
    assert.deepEqual(
      outcome.tests.map((test) => [test.scenario, test.classes.at(-1)!.class]),
      [
        ["list-orders", "passed"],
        ["place-order", "passed"],
        ["follow-order", "unfeasible"],
      ],
    );
    assert.match(
      messages(outcome),
      /Scenarios of the plan without a test, the agent that writes having said why \(1 of 3\): follow-order \(The shop offers no way to follow an order\.\)/,
    );
  });

  it("fails when a scenario has neither a test that counts nor a reason, and says how many are expected", async () => {
    const { outcome } = await design(replies([...valid(1), [run(broken("place-order"), "r-place-order")], [givenUp("g1")], [givenUp("g2")]]), {
      check: SKELETON_REFUSED,
    });
    assert.equal(outcome.ok, false);
    assert.match(messages(outcome), /The design failed: 1 test was obtained, 2 are expected, one per scenario of the plan\./);
  });
});

describe("the review of each test for coherence with its scenario", () => {
  it("is done by an agent of its own, in a session of its own, once the test passed, and kept with the test", async () => {
    const report = (id: string, findings: unknown[]): Call => ({ id, name: "report_findings", arguments: { findings } });
    // The review of a test runs while its scenario is closed: its turn, which its report ends, comes before the next of the agent that writes.
    const reviewed = (name: string, findings: unknown[] = []) => [[run(spec(name), `r-${name}`)], [close(`c-${name}`)], [report(`f-${name}`, findings)]];
    const fault = [{ where: "step 1", what: "No assertion verifies the orders." }];
    const turns = [
      ...reviewed("list-orders"),
      // The second test is found at fault: the agent that wrote it is told once, and keeps it as it is.
      ...reviewed("place-order", fault).slice(0, 3),
      [close("c2-place-order")],
      ...reviewed("follow-order"),
    ];
    const { outcome, server } = await design(replies(turns), { reviewTests: true });
    assert.equal(outcome.ok, true, messages(outcome));
    // No call to the model but those of the plan and these turns: a review is one call.
    assert.equal(server.requests.length, 3 + turns.length);
    assert.deepEqual(
      outcome.tests.map((test) => [test.scenario, test.classes.at(-1)!.class, test.review?.findings]),
      [
        ["list-orders", "passed", []],
        ["place-order", "passed", fault],
        ["follow-order", "passed", []],
      ],
    );
    assert.match(told(server, "c-place-order"), /^Warning \(TEST-COHERENCE\): another agent read the test of scenario place-order against its sheet/);
    assert.deepEqual(stateOf(outcome).tests[1]!.review!.findings, fault);
  });
});

describe("the review of the code of each test for its quality", () => {
  it("is done by an agent of its own, with the instructions of the caller, after the review of coherence, and kept with the test", async () => {
    const report = (id: string, name: string, findings: unknown[]): Call => ({ id, name, arguments: { findings } });
    const dated = [{ where: "step 1", what: "The count asserted changes with the data.", concerns: "plan" }];
    // Each review runs in a session of its own while the scenario is closed, and its report ends it: coherence first, then the code.
    const reviewed = (name: string, findings: unknown[] = []) => [
      [run(spec(name), `r-${name}`)],
      [close(`c-${name}`)],
      [report(`f-${name}`, "report_findings", [])],
      [report(`q-${name}`, "report_quality", findings)],
    ];
    const { outcome, server } = await design(replies([...reviewed("list-orders", dated), ...reviewed("place-order"), ...reviewed("follow-order")]), {
      reviewTests: true,
      reviewCode: true,
      reviewerCharter: "Review the code against the charter.",
      reviewModel: "reviewing-model",
    });
    // The agents that review work with their own model, and the one that writes keeps its own.
    const models = (text: string) =>
      server.requests.filter(({ body }) => JSON.stringify(body).includes(text)).map(({ body }) => (body as { model: string }).model);
    assert.deepEqual([...new Set(models('"name":"report_quality"'))], ["reviewing-model"]);
    assert.deepEqual([...new Set(models('"name":"run_test"'))], [MODEL]);
    assert.equal(outcome.ok, true, messages(outcome));
    assert.deepEqual(
      outcome.tests.map((test) => [test.scenario, test.review?.findings, test.quality?.findings]),
      [
        ["list-orders", [], dated],
        ["place-order", [], []],
        ["follow-order", [], []],
      ],
    );
    assert.ok(JSON.stringify(server.requests.map((request) => request.body)).includes("Review the code against the charter."));
    // Without the instructions of a reviewer, or when the review of the code is not asked, no code is reviewed.
    for (const setup of [{ reviewCode: true }, { reviewerCharter: "Review the code against the charter." }]) {
      const plain = await design(replies(valid(3)), setup);
      assert.deepEqual(
        plain.outcome.tests.map((test) => test.quality),
        [undefined, undefined, undefined],
      );
    }
  });
});
