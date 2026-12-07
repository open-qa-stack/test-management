import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import {
  BRANCH,
  DONE,
  FakeTestRunner,
  MODEL,
  broken,
  close,
  design,
  firstMessage,
  git,
  look,
  messages,
  replies,
  run,
  sessions,
  spec,
  specsOf,
  told,
  valid,
  write,
  type Call,
} from "./designer-support.ts";
import { toolCalls } from "@open-qa-stack/testing";

/** The test of the first scenario, as the first design writes it. */
const LISTING = "apps/shop/tests/orders/listing/list-orders.spec.ts";

/** The test of the last scenario, as the first design writes it. */
const GONE = "apps/shop/tests/orders/listing/follow-order.spec.ts";

/** A call that asks for the repair of tests. */
const repair = (id: string, ...paths: string[]): Call => ({ id, name: "repair_tests", arguments: { paths } });

/** A test repository whose tests a design wrote, the first of them broken since, as by a change of the application. */
async function designed(): Promise<string> {
  const { outcome, root } = await design(replies(valid(3)));
  assert.equal(outcome.ok, true, messages(outcome));
  writeFileSync(join(root, LISTING), broken("list-orders"));
  git(root, "commit", "-q", "-am", "test: break the listing");
  return root;
}

describe("a design that repairs tests the repository has", () => {
  it("writes the test again in its own file, from the scenario of the plan that wrote it, and commits it on the branch", async () => {
    const root = await designed();
    const after = { id: "after", name: "tests_list", arguments: {} };
    const planning = [{ body: toolCalls(MODEL, [repair("fix", LISTING)]) }, { body: toolCalls(MODEL, [after]) }, { body: toolCalls(MODEL, []) }];
    const runner = new FakeTestRunner();
    // A first text other than the one the repository has is refused: the test runs as it is first.
    const writing = [[run(spec("list-orders"), "other")], [run(broken("list-orders").trimEnd(), "r0")], [look("l0")], ...write("list-orders")];
    const { outcome, server } = await design([...planning, ...replies(writing)], {
      root,
      runner,
      plan: false,
      branch: null,
      continued: BRANCH,
      brief: "Fix the failing test list-orders.spec.ts.",
    });
    assert.equal(outcome.ok, true, messages(outcome));
    assert.equal(outcome.repaired, true);
    assert.deepEqual(
      outcome.tests.map((test) => test.path),
      [LISTING],
    );
    // Once the repair is asked, the session that plans is over.
    assert.match(told(server, "other"), /^Refused \(REPAIR-AS-IS\): the test this scenario repairs has not run as the repository has it\./);
    assert.equal(told(server, "after"), "The repair is accepted, and this session is over. Answer with one sentence; call no more tools.");
    assert.match(messages(outcome), /The tests to repair: apps\/shop\/tests\/orders\/listing\/list-orders\.spec\.ts\./);
    assert.equal(specsOf(root).length, 3);
    assert.doesNotMatch(git(root, "show", `${BRANCH}:${LISTING}`), /BROKEN/);
    assert.doesNotMatch(readFileSync(join(root, LISTING), "utf8"), /BROKEN/);
    // Each run of the repaired test replaces its file, which the repository has, for the time of the run.
    assert.ok(runner.runs.length > 0);
    assert.deepEqual(new Set(runner.runs.map((test) => [test.path, test.replaces].join(" "))), new Set([`${LISTING} true`]));
    // The session that writes is told what it repairs: the file, its text now, and to run it first.
    const request = firstMessage(sessions(server).at(-1)!);
    assert.match(
      request,
      /^Repair the test of this scenario for the environment local: the repository has it in apps\/shop\/tests\/orders\/listing\/list-orders\.spec\.ts/,
    );
    assert.match(request, /First call run_test with its text as it is/);
    assert.match(request, /\/\/ BROKEN/);
    // Its test is the one of the repository, not the skeleton of its plan, which may verify less.
    assert.doesNotMatch(request, /check the skeleton/);
    assert.match(request, /Next: call run_test with the text of the test as the repository has it, unchanged\.$/);
  });

  it("tells the session that repairs a test how it failed in the suite, what the planning found, and to make it hold the data the other tests leave", async () => {
    const root = await designed();
    const found: Call = {
      id: "fix",
      name: "repair_tests",
      arguments: { paths: [LISTING], instruction: "Another test adds an order:\n  look for the one this test creates." },
    };
    const planning = [{ body: toolCalls(MODEL, [found]) }, { body: toolCalls(MODEL, []) }];
    const writing = [[run(broken("list-orders").trimEnd(), "r0")], [look("l0")], ...write("list-orders")];
    const { outcome, server } = await design([...planning, ...replies(writing)], {
      root,
      plan: false,
      branch: null,
      continued: BRANCH,
      brief: "Repair the tests that failed in the suite.",
      batch: { suiteFailures: new Map([[LISTING, "Expected 1-1 of 1, received 1-2 of 2."]]) },
    });
    assert.equal(outcome.ok, true, messages(outcome));
    const request = firstMessage(sessions(server).at(-1)!);
    assert.match(request, /It passes alone, but failed when the whole suite ran, after the tests that change the data: Expected 1-1 of 1, received 1-2 of 2\./);
    assert.match(
      request,
      /The session that planned the repair looked into the cause, and says: "Another test adds an order: look for the one this test creates\."/,
    );
    assert.match(request, /First call run_test with its text as it is; then make it hold whatever they leave/);
    assert.match(request, /never a total, a count of rows, a pagination text or which row comes first/);
    // It keeps what broke the test, for the plans after it: it has the tool that remembers, which a session that writes a test lacks.
    assert.match(request, /Once it passes, keep with remember, as a pitfall, what broke it/);
    const toolsOf = (at: number) =>
      sessions(server)
        .at(at)!
        .tools.map((tool) => tool.function.name);
    assert.deepEqual(
      ["remember", "recall"].map((name) => toolsOf(-1).includes(name)),
      [true, true],
    );
  });

  it("tells the session that repairs a test what the person asks to change, in their words", async () => {
    const root = await designed();
    const asked: Call = {
      id: "fix",
      name: "repair_tests",
      arguments: { paths: [LISTING], instruction: "Check the heading\n  Orders, not the title of the page." },
    };
    const planning = [{ body: toolCalls(MODEL, [asked]) }, { body: toolCalls(MODEL, []) }];
    const writing = [[run(broken("list-orders").trimEnd(), "r0")], [look("l0")], ...write("list-orders")];
    const { outcome, server } = await design([...planning, ...replies(writing)], {
      root,
      plan: false,
      branch: null,
      continued: BRANCH,
      brief: "Correct list-orders.spec.ts: check the heading Orders, not the title of the page.",
    });
    assert.equal(outcome.ok, true, messages(outcome));
    const request = firstMessage(sessions(server).at(-1)!);
    assert.match(
      request,
      /the repository has it in apps\/shop\/tests\/orders\/listing\/list-orders\.spec\.ts, and the person asks: "Check the heading Orders, not the title of the page\."/,
    );
    assert.match(request, /then change it as the person asks, keep to the scenario below in all they say nothing of, and run it again/);
    // A repair the person asks for reads the memory, and keeps nothing in it.
    assert.deepEqual(
      ["remember", "recall"].map((name) =>
        sessions(server)
          .at(-1)!
          .tools.some((tool) => tool.function.name === name),
      ),
      [false, true],
    );
    assert.doesNotMatch(request, /the person says it fails/);
  });

  it("changes a block the repaired test imports, and runs again every test that uses it, kept with the design", async () => {
    const root = await designed();
    const BLOCK = "apps/shop/blocks/orders.ts";
    const OTHER = specsOf(root).find((path) => path !== LISTING && path !== GONE)!;
    const blockText = (title: string) =>
      `import { test } from "@playwright/test";\n\n/** Opens the orders. */\nexport function openOrders(page: { goto(url: string): Promise<void> }): Promise<void> {\n  return test.step("${title}", async () => {\n    await page.goto("/orders");\n  });\n}\n`;
    const importing = (text: string) => `import { openOrders } from "../../../blocks/orders.ts";\n${text}`;
    mkdirSync(join(root, "apps/shop/blocks"), { recursive: true });
    writeFileSync(join(root, BLOCK), blockText("Open the orders"));
    writeFileSync(join(root, LISTING), importing(broken("list-orders")));
    writeFileSync(join(root, OTHER), importing(readFileSync(join(root, OTHER), "utf8")));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "test: share the opening of the orders");
    const asIs = readFileSync(join(root, LISTING), "utf8").trimEnd();
    const planning = [{ body: toolCalls(MODEL, [repair("fix", LISTING)]) }, { body: toolCalls(MODEL, []) }];
    const fixed: Call = {
      id: "r1",
      name: "run_test",
      arguments: {
        content: importing(spec("list-orders")),
        blocks: [{ application: "shop", file: "orders.ts", content: blockText("Open the list of the orders"), reason: "The orders are a list now." }],
      },
    };
    const runner = new FakeTestRunner();
    const writing = [[run(asIs, "r0")], [look("l0")], [fixed], [close("c1")], DONE];
    const { outcome } = await design([...planning, ...replies(writing)], { root, runner, plan: false, branch: null, continued: BRANCH });
    assert.equal(outcome.ok, true, messages(outcome));
    assert.match(git(root, "show", `${BRANCH}:${BLOCK}`), /"Open the list of the orders"/);
    // Once the design is over, every test that uses the block runs again, with no agent: the one repaired with its new text.
    const state = JSON.parse(readFileSync(outcome.statePath!, "utf8")) as { blockReplay?: unknown };
    assert.deepEqual(state.blockReplay, {
      blocks: [BLOCK],
      tests: [LISTING, OTHER].sort().map((path) => ({ path, verdict: "passed" })),
    });
    assert.match(messages(outcome), /Blocks changed: apps\/shop\/blocks\/orders\.ts\. The tests that use them, run again: /);
    assert.ok(runner.runs.some((test) => test.path === OTHER && test.replaces === true));
  });

  it("leaves the test as the repository has it when its repair does not pass", async () => {
    const root = await designed();
    const before = readFileSync(join(root, LISTING), "utf8");
    const planning = [{ body: toolCalls(MODEL, [repair("fix", LISTING)]) }, { body: toolCalls(MODEL, []) }];
    // The agent never runs the test as it is, and the harness closes its scenario.
    const writing = Array.from({ length: 5 }, (_, rank) => [run(spec("list-orders"), `other-${rank}`)]);
    const { outcome } = await design([...planning, ...replies([...writing, DONE])], { root, plan: false, branch: null, continued: BRANCH });
    assert.match(messages(outcome), /closed by the harness \(REPAIR-AS-IS\)/);
    assert.equal(readFileSync(join(root, LISTING), "utf8"), before);
    // What git prints ends with no blank.
    assert.equal(git(root, "show", `${BRANCH}:${LISTING}`), before.trimEnd());
  });

  it("refuses a path that is no test and a test no plan records, with what to do", async () => {
    const root = await designed();
    writeFileSync(join(root, "apps", "shop", "tests", "orders", "listing", "by-hand.spec.ts"), broken("by hand"));
    // A test a design wrote whose file is gone since is no test to repair.
    git(root, "rm", "-q", GONE);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "test: add a test by hand");
    const calls = [[repair("unknown", GONE, "apps/shop/tests/orders/listing/by-hand.spec.ts")], DONE];
    const { outcome, server } = await design(replies(calls), { root, plan: false, branch: null, continued: BRANCH });
    assert.equal(outcome.ok, false);
    assert.equal(
      told(server, "unknown"),
      [
        `Refused (REPAIR-UNKNOWN): the repository has no test at ${GONE}. Call tests_list for the paths of its tests.`,
        "Refused (REPAIR-UNPLANNED): no plan records the scenario of apps/shop/tests/orders/listing/by-hand.spec.ts, which was not written by a design. Leave it out, or plan a scenario for what it verifies with propose_plan instead.",
        "Nothing else was refused.",
      ].join("\n"),
    );
  });
});
