import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { PersonMessage, TerminalEvent } from "@open-qa-stack/domain";
import { AgentQuestions, ASK_TOOL, MAX_QUESTIONS } from "../src/arbiter/agent-questions.ts";
import { Arbiter, MAX_ANSWER_LENGTH, type ArbiterSession } from "../src/arbiter/arbiter.ts";
import { ARBITER_INSTRUCTIONS, arbiterRequest } from "../src/arbiter/arbiter-prompt.ts";
import { Journal } from "../src/common/journal.ts";
import type { Inbox } from "../src/common/inbox.ts";

const COUNTERS = { iterations: 1, actions: 1, elapsedMs: 1 };
const END: TerminalEvent = { type: "end", counters: COUNTERS };

/** An arbiter whose session answers what it is given, with the tasks it was run with. */
function answering(answer: unknown): { readonly arbiter: Arbiter; readonly tasks: Parameters<ArbiterSession>[0][] } {
  const tasks: Parameters<ArbiterSession>[0][] = [];
  const arbiter = new Arbiter(async (task) => {
    tasks.push(task);
    assert.equal(typeof task.reminder(), "string");
    await task.tools[0]!.execute({ answer });
    assert.equal(task.reminder(), undefined);
    return END;
  });
  return { arbiter, tasks };
}

/** An inbox whose messages come as the clock goes: each at the moment it is given. */
function inboxOf(messages: readonly (PersonMessage & { readonly at: number })[], clock: { now: number }): Inbox & { readonly taken: number[] } {
  const taken: number[] = [];
  return {
    taken,
    pending: () => messages.filter(({ at, number }) => at <= clock.now && !taken.includes(number)),
    heard: () => [],
    delivered: (through) => taken.push(through),
  };
}

describe("the arbiter", () => {
  it("answers in a session of its own, told what the person asked, what the agent works on and its question, on one line", async () => {
    const { arbiter, tasks } = answering(`Keep the spec.\n  It ${"x".repeat(MAX_ANSWER_LENGTH)}`);
    const answer = await arbiter.answer({
      role: "writer",
      question: "Spec or screen?",
      choices: ["spec", "screen"],
      brief: "Test the quotes.",
      context: "The test of a quote.",
    });
    assert.equal(answer.length, MAX_ANSWER_LENGTH);
    assert.match(answer, /^Keep the spec\. It x+…$/);
    assert.deepEqual([tasks[0]!.agent, tasks[0]!.instructions], ["arbiter", ARBITER_INSTRUCTIONS]);
    assert.equal(
      tasks[0]!.request,
      "What the person asked of the work:\nTest the quotes.\n\nWhat the writer works on:\nThe test of a quote.\n\nThe writer asks:\nSpec or screen?\n\nThe answers it proposes:\n- spec\n- screen\n\nNext: call give_answer with your answer.",
    );
  });

  it("is told when the person asked nothing in particular, and nothing of the work or of the answers when there are none", () => {
    assert.equal(
      arbiterRequest({ role: "planner", question: "Which level?" }),
      "What the person asked of the work:\nNothing in particular: test what the knowledge base holds.\n\nThe planner asks:\nWhich level?\n\nNext: call give_answer with your answer.",
    );
    assert.equal(arbiterRequest({ role: "planner", question: "Which level?", choices: [] }).includes("proposes"), false);
  });

  it("throws when its session fails, reaches a limit or ends without an answer, with why", async () => {
    const ending = (last: unknown) => new Arbiter(async () => last as TerminalEvent).answer({ role: "planner", question: "?" });
    await assert.rejects(ending({ type: "error", error: new Error("The model answered 500."), counters: COUNTERS }), /^Error: The model answered 500\.$/);
    await assert.rejects(
      ending({ type: "stopped", reason: { limit: "iterations" }, counters: COUNTERS }),
      /^Error: the arbiter reached its iterations limit\.$/,
    );
    await assert.rejects(ending(END), /^Error: the arbiter ended without an answer\.$/);
  });
});

describe("the questions of the agents", () => {
  it("are answered by the arbiter when no person asked to be questioned, each written to the journal with who answered", async () => {
    const journal = new Journal();
    const { arbiter, tasks } = answering("Look at the screen first.");
    const tool = new AgentQuestions({ arbiter, journal, brief: "Test the quotes." }).tool("writer", "The test of a quote.");
    assert.equal(tool.name, ASK_TOOL);
    assert.deepEqual(await tool.execute({ question: "Spec or screen?", choices: ["spec", "screen"] }), { answer: "Look at the screen first.", by: "arbiter" });
    assert.match(tasks[0]!.request, /What the writer works on:\nThe test of a quote\./);
    await new AgentQuestions({ arbiter, journal }).tool("planner").execute({ question: "Which level?" });
    assert.deepEqual(
      journal.entries().map(({ message }) => message),
      [
        "The writer asks: Spec or screen? — choices: spec / screen",
        "The arbiter answers the writer: Look at the screen first.",
        "The planner asks: Which level?",
        "The arbiter answers the planner: Look at the screen first.",
      ],
    );
  });

  it("are answered by the person who asked to be questioned, with the next message they send within the wait", async () => {
    const clock = { now: 0 };
    const inbox = inboxOf([{ number: 3, text: "Keep the spec.", at: 2500 }], clock);
    const { arbiter, tasks } = answering("unused");
    const slept: number[] = [];
    const questions = new AgentQuestions({
      arbiter,
      journal: new Journal(),
      person: { inbox, waitMs: 60_000 },
      now: () => clock.now,
      sleep: async (ms) => {
        slept.push(ms);
        clock.now += ms;
      },
    });
    assert.deepEqual(await questions.tool("writer").execute({ question: "Spec or screen?" }), { answer: "Keep the spec.", by: "person" });
    assert.deepEqual([slept, inbox.taken, tasks.length], [[1000, 1000, 1000], [3], 0]);
  });

  it("go to the arbiter once the wait for the person is over, and tell the agent to decide when it gives no answer", async () => {
    const clock = { now: 0 };
    const failing = new Arbiter(async () => END);
    const questions = new AgentQuestions({
      arbiter: failing,
      journal: new Journal(),
      person: { inbox: inboxOf([], clock), waitMs: 1500 },
      now: () => clock.now,
      sleep: async (ms) => {
        clock.now += ms;
      },
    });
    assert.deepEqual(await questions.tool("planner").execute({ question: "Which level?" }), {
      answer: "No answer could be had (the arbiter ended without an answer.): decide with what you read and saw, and say why.",
      by: "arbiter",
    });
    assert.equal(clock.now, 1500);
    const thrown = new AgentQuestions({ arbiter: new Arbiter(() => Promise.reject("down")), journal: new Journal() });
    assert.match(String(((await thrown.tool("planner").execute({ question: "?" })) as { answer: string }).answer), /^No answer could be had \(down\)/);
  });

  it("are refused past the most a design may ask, with what to do", async () => {
    const tool = new AgentQuestions({ arbiter: answering("Yes.").arbiter, journal: new Journal() }).tool("planner");
    for (let asked = 0; asked < MAX_QUESTIONS; asked++) await tool.execute({ question: "?" });
    assert.deepEqual(await tool.execute({ question: "?" }), {
      error: `The ${MAX_QUESTIONS} questions of this design are asked already: decide with what you read and saw, and say why in your work.`,
    });
  });

  it("wait with a timer when given none", async () => {
    const clock = { now: 0 };
    const questions = new AgentQuestions({ arbiter: answering("Yes.").arbiter, journal: new Journal(), person: { inbox: inboxOf([], clock), waitMs: 1 } });
    assert.deepEqual(await questions.tool("planner").execute({ question: "?" }), { answer: "Yes.", by: "arbiter" });
  });
});
