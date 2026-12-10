import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import {
  AgentRuntimeError,
  validateConfig,
  type AgentEvent,
  type AgentRuntime,
  type AgentSession,
  type RepositoryTest,
  type ResolvedConfig,
  type SessionOptions,
  type TerminalEvent,
  type TraceLine,
} from "@open-qa-stack/domain";
import { configText } from "@open-qa-stack/testing/test-repository";
import { MAX_FOUND_TESTS, MAX_READ_TEXT, Receptionist, type ReceptionCatalog } from "../src/receptionist/receptionist.ts";
import { RECEPTIONIST_INSTRUCTIONS, receptionRequest } from "../src/receptionist/receptionist-prompt.ts";
import { say, SpokenInbox } from "./spoken-inbox.ts";

const COUNTERS = { iterations: 1, actions: 1, elapsedMs: 1 };
const END: TerminalEvent = { type: "end", counters: COUNTERS };

/** What the agent does in one turn: it calls the tools it wants, then gives the events that end the turn. */
type Turn = (call: (tool: string, args?: unknown) => Promise<string>) => Promise<AgentEvent[]>;

/** A runtime that calls no model: each message plays the next turn of the script, and an end once the script is over. */
class ScriptRuntime implements AgentRuntime {
  public opened: SessionOptions | undefined;
  public readonly sent: string[] = [];
  readonly #turns: Turn[];

  constructor(turns: readonly Turn[]) {
    this.#turns = [...turns];
  }

  async openSession(options: SessionOptions): Promise<AgentSession> {
    this.opened = options;
    const { sent } = this;
    const turns = this.#turns;
    return {
      async *send(message: string): AsyncIterable<AgentEvent> {
        sent.push(message);
        const turn = turns.shift() ?? (async () => [END]);
        yield* await turn(async (name, args = {}) => String(await options.tools.find((tool) => tool.name === name)!.execute(args)));
      },
      close: async () => {},
    };
  }

  async close(): Promise<void> {}
}

const config: ResolvedConfig = (() => {
  const result = validateConfig(configText("http://127.0.0.1:1/v1"), { SHOP_DB_URL: "postgres://localhost/shop" });
  assert.ok(result.ok, JSON.stringify(result));
  return result.config;
})();

const test = (path: string, title: string, more: Partial<RepositoryTest> = {}): RepositoryTest => ({
  path,
  title,
  steps: [],
  tags: [],
  applications: [],
  ...more,
});

const SEARCH = test("apps/shop/tests/orders/search-orders.spec.ts", "Search the orders", {
  steps: ["Open the orders", "Search by customer"],
  tags: ["@level-smoke"],
  applications: ["shop"],
  level: "smoke",
  domain: "orders",
  feature: "search",
});
const PLACE = test("apps/shop/tests/orders/place-order.spec.ts", "Place an order", { applications: ["shop"], level: "functional", domain: "orders" });
const BARE = test("apps/ledger/tests/bare.spec.ts", "A bare test");

/** A catalogue of the given tests, whose files hold the given texts. */
const catalogOf = (tests: readonly RepositoryTest[], files: Readonly<Record<string, string>> = {}): ReceptionCatalog => ({
  tests: async () => tests,
  source: async (path) => files[path],
});

/** Runs the receptionist on a script, and gives what it came to with what it traced and what it was sent. */
async function receive(turns: readonly Turn[], catalog: ReceptionCatalog, options: { inbox?: SpokenInbox } = {}) {
  const runtime = new ScriptRuntime(turns);
  const traced: TraceLine[] = [];
  const reception = await new Receptionist({
    config,
    environment: "local",
    repositoryRoot: mkdtempSync(join(tmpdir(), "oqas-reception-")),
    env: {},
    runtime,
    brief: "Do we have enough smoke tests of the orders?",
    levels: ["smoke", "functional", "business"],
    catalog,
    observe: (line) => traced.push(line),
    now: () => new Date("2026-12-05T08:00:00.000Z"),
    ...options,
  }).run();
  return { reception, traced, runtime };
}

describe("the receptionist", () => {
  it("answers a question from the tests it finds and reads, and has nothing designed", async () => {
    let found: string[] = [];
    const { reception, traced, runtime } = await receive(
      [
        async (call) => {
          found = [
            await call("find_tests", { text: "ORDERS search", application: "shop", level: "smoke", domain: "orders" }),
            await call("find_tests", { text: "bare" }),
            await call("find_tests", { text: "invoice" }),
            await call("read_test", { path: SEARCH.path }),
            await call("read_test", { path: PLACE.path }),
            await call("read_test", { path: "apps/shop/tests/none.spec.ts" }),
          ];
          return [{ type: "text", text: "One smoke test covers the search of the orders." }, END];
        },
      ],
      catalogOf([SEARCH, PLACE, BARE], { [SEARCH.path]: "test('Search the orders')", [PLACE.path]: "x".repeat(MAX_READ_TEXT + 5) }),
    );
    assert.deepEqual(reception, { kind: "answered" });
    assert.deepEqual(found.slice(0, 3), [
      `1 test matches:\n- ${SEARCH.path} › Search the orders (level smoke; domain orders; feature search; applications shop); steps: Open the orders / Search by customer`,
      `1 test matches:\n- ${BARE.path} › A bare test (no tag)`,
      "No test of the repository matches.",
    ]);
    assert.equal(found[3], "test('Search the orders')");
    assert.equal(found[4], `${"x".repeat(MAX_READ_TEXT)}\n… (the rest of the file is left out)`);
    assert.equal(found[5], "The repository holds no test at apps/shop/tests/none.spec.ts: name a file as find_tests gives it.");
    assert.equal(runtime.opened?.agent, "receptionist");
    assert.deepEqual(
      runtime.opened?.tools.map((tool) => tool.name),
      ["find_tests", "read_test", "design_tests"],
    );
    assert.equal(runtime.sent[0], receptionRequest("Do we have enough smoke tests of the orders?", ["smoke", "functional", "business"], 3));
    assert.deepEqual(
      traced.map((line) => [line.phase, line.actor, line.event.type]),
      [
        ["reception", "harness", "started"],
        ["reception", "harness", "message"],
        ["reception", "agent", "text"],
        ["reception", "agent", "end"],
        ["reception", "harness", "usage"],
        ["reception", "harness", "finished"],
      ],
    );
    assert.deepEqual(traced.at(-1)?.event, { type: "finished", outcome: "done" });
  });

  it("lists the first tests of a wide search, and says how to see the others", async () => {
    let listed = "";
    const many = Array.from({ length: MAX_FOUND_TESTS + 2 }, (_, at) => test(`apps/shop/tests/t-${at}.spec.ts`, `Test ${at}`));
    await receive(
      [
        async (call) => {
          listed = await call("find_tests");
          return [END];
        },
      ],
      catalogOf(many),
    );
    const lines = listed.split("\n");
    assert.equal(lines[0], `${MAX_FOUND_TESTS + 2} tests match:`);
    assert.equal(lines.length, MAX_FOUND_TESTS + 2);
    assert.equal(lines.at(-1), `The first ${MAX_FOUND_TESTS} are listed: narrow the search to see the others.`);
  });

  it("has tests designed at the levels it chose, in the order of the pyramid, the last call holding", async () => {
    let told = "";
    const { reception } = await receive(
      [
        async (call) => {
          await call("design_tests", { levels: ["smoke"] });
          told = await call("design_tests", { levels: ["business", "smoke"] });
          return [{ type: "text", text: "The agents design smoke and business tests of the orders." }, END];
        },
      ],
      catalogOf([SEARCH]),
    );
    assert.deepEqual(reception, { kind: "design", levels: ["smoke", "business"] });
    assert.equal(
      told,
      "The agents design the tests at the levels smoke, business once you end your turn: say in one sentence what they will design, and call no more tools.",
    );
  });

  it("stops without an answer when its session fails or reaches a limit", async () => {
    const failed = await receive([async () => [{ type: "error", error: new AgentRuntimeError("Cannot reach the model."), counters: COUNTERS }]], catalogOf([]));
    assert.deepEqual(failed.reception, { kind: "failed", reason: "The session of the receptionist failed: Cannot reach the model." });
    assert.deepEqual(failed.traced.at(-1)?.event, { type: "finished", outcome: "failed" });
    const stopped = await receive([async () => [{ type: "stopped", reason: { limit: "actions", counters: COUNTERS } }]], catalogOf([]));
    assert.deepEqual(stopped.reception, { kind: "failed", reason: "The receptionist reached its actions limit.", stoppedBy: "actions" });
    assert.deepEqual(stopped.traced.at(-1)?.event, { type: "finished", outcome: "truncated" });
  });

  it("hears the person while it reads, and ends its phase as failed when its session cannot open", async () => {
    const inbox = join(tmpdir(), `reception-inbox-${process.pid}`);
    say(inbox, "Only the screens, please.");
    const { runtime, traced } = await receive([async () => [END]], catalogOf([]), { inbox: new SpokenInbox(inbox) });
    assert.match(runtime.sent[0]!, /Only the screens, please\./);
    assert.ok(traced.some((line) => line.event.type === "person"));
    const refusing: AgentRuntime = {
      openSession: async () => {
        throw new Error("No session.");
      },
      close: async () => {},
    };
    const traces: TraceLine[] = [];
    await assert.rejects(
      new Receptionist({
        config,
        environment: "local",
        repositoryRoot: mkdtempSync(join(tmpdir(), "oqas-reception-")),
        env: {},
        runtime: refusing,
        brief: "Test the orders.",
        levels: ["functional"],
        catalog: catalogOf([]),
        observe: (line) => traces.push(line),
      }).run(),
      /No session\./,
    );
    assert.deepEqual(traces.at(-1)?.event, { type: "finished", outcome: "failed" });
  });

  it("knows the agents read the request whole, so that it never tells the person a part of it is lost", () => {
    assert.match(
      RECEPTIONIST_INSTRUCTIONS,
      /The agents read the request of the person in their own words, whole: what it says beyond the levels .* reaches them too\./,
    );
  });

  it("is told what was asked, each level it may have designed with what it covers, and how many tests there are", () => {
    assert.equal(
      receptionRequest("Is the search covered?", ["smoke", "cross-application", "end-to-end"], 1),
      [
        "What the person asks:\n<request>\nIs the search covered?\n</request>",
        "The levels the tests may be designed at:\n- smoke: a screen or an API answers and shows what it must, in a few quick checks\n- cross-application: a journey that crosses several applications\n- end-to-end: a whole journey of a user, from its start to its end",
        "The test repository holds 1 test.",
      ].join("\n\n"),
    );
  });
});
