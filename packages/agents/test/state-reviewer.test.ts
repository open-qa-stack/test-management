import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { FinalToolResult, type TerminalEvent } from "@open-qa-stack/domain";
import type { ReviewSession } from "../src/plan-reviewer/plan-reviewer.ts";
import { StateReviewer } from "../src/plan-reviewer/state-reviewer.ts";
import { STATE_REVIEWER_INSTRUCTIONS } from "../src/plan-reviewer/state-reviewer-prompt.ts";

const COUNTERS = { iterations: 1, actions: 0, elapsedMs: 1 };
const END = { type: "end", counters: COUNTERS } as unknown as TerminalEvent;
const ITEMS = [
  { key: "list#value#0.id", what: "scenario list, expect 1.1 expects 5 at 0.id, a position in a list of records", scenario: "List the requests." },
  { key: "sorted#text#1 - 1 of 1", what: 'scenario sorted, expect 2.1 expects "1 - 1 of 1", which counts what a list holds', scenario: "Sort the requests." },
];

describe("the reviewer of a plan, asked about results bound to the state of the data", () => {
  it("runs in a session of its own, given each result and its scenario, and reports through its one tool", async () => {
    const tasks: Parameters<ReviewSession>[0][] = [];
    const reviewer = new StateReviewer(async (task) => {
      tasks.push(task);
      const reminded = task.reminder();
      const answer = await task.tools[0]!.execute({
        results: [
          { key: "list#value#0.id", needed: false, reason: `The rule is that\n the requests are listed. ${"x".repeat(400)}` },
          { key: "sorted#text#1 - 1 of 1", needed: true, reason: "The rule is the page." },
          { key: "other", needed: true, reason: "Not asked." },
          { key: "sorted#text#1 - 1 of 1", needed: "yes", reason: "No verdict." },
          null,
        ],
      });
      // The report ends the turn: the model is not called again to say so.
      assert.deepEqual(answer, new FinalToolResult("Recorded."));
      assert.deepEqual([typeof reminded, task.reminder()], ["string", undefined]);
      return END;
    });
    // An entry whose key was not asked, or without its verdict, is left out; a reason is put on one line and cut.
    assert.deepEqual(await reviewer.judge(ITEMS), [
      { key: "list#value#0.id", needed: false, reason: `The rule is that the requests are listed. ${"x".repeat(400)}`.slice(0, 300) },
      { key: "sorted#text#1 - 1 of 1", needed: true, reason: "The rule is the page." },
    ]);
    const [task] = tasks;
    assert.equal(task!.agent, "plan-reviewer");
    assert.equal(task!.instructions, STATE_REVIEWER_INSTRUCTIONS);
    assert.deepEqual(
      task!.tools.map((tool) => tool.name),
      ["report_state"],
    );
    assert.equal(
      task!.request,
      [
        "### list#value#0.id\nscenario list, expect 1.1 expects 5 at 0.id, a position in a list of records.\nThe scenario:\nList the requests.",
        '### sorted#text#1 - 1 of 1\nscenario sorted, expect 2.1 expects "1 - 1 of 1", which counts what a list holds.\nThe scenario:\nSort the requests.',
        "Next: call report_state with each key.",
      ].join("\n\n"),
    );
    assert.match(STATE_REVIEWER_INSTRUCTIONS, /When in doubt, the scenario needs it/);
  });

  it("reports none for a call without results, and throws when its session fails, reaches a limit or ends without a report", async () => {
    const calling =
      (args: unknown): ReviewSession =>
      async (task) => {
        await task.tools[0]!.execute(args);
        return END;
      };
    assert.deepEqual(await new StateReviewer(calling({})).judge(ITEMS), []);
    assert.deepEqual(await new StateReviewer(calling(null)).judge(ITEMS), []);
    const ending = (last: unknown) => new StateReviewer(async () => last as TerminalEvent).judge(ITEMS);
    await assert.rejects(ending({ type: "error", error: new Error("The model answered 500."), counters: COUNTERS }), /^Error: The model answered 500\.$/);
    await assert.rejects(
      ending({ type: "stopped", reason: { limit: "iterations" }, counters: COUNTERS }),
      /^Error: the review reached its iterations limit\.$/,
    );
    await assert.rejects(ending(END), /^Error: the review ended without a report\.$/);
  });
});
