import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { PlanReview, TestPlan, ToolDefinition } from "@open-qa-stack/domain";
import { Journal } from "../src/common/journal.ts";
import type { DuplicateJudge, JudgedDuplicate } from "../src/designer/duplicate-judge.ts";
import { KnownRoutes } from "../src/designer/known-routes.ts";
import { PlanProposal, type PlanRules, type SubmittedPlan, type SubmittedScenario, type SubmittedStep } from "../src/designer/plan-proposal.ts";
import { ScreenWatch, type CheckedTarget, type NamedTarget, type TargetMatcher } from "../src/designer/screen-watch.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";

/** The targets a page of these tests is asked about, which all have a name. */
const named = (targets: readonly CheckedTarget[]) => targets as readonly NamedTarget[];

/** A step as these tests write it: it cites the first action, which opened the orders, unless it cites others. */
type Step = Omit<SubmittedStep, "actions"> & { readonly actions?: readonly number[] };
/** A scenario as these tests write it. */
type Scenario = Omit<SubmittedScenario, "steps"> & { readonly steps: readonly Step[] };
/** A plan as these tests write it. */
interface Plan {
  readonly scenarios: readonly Scenario[];
  readonly accepts?: readonly number[];
  readonly uncovered?: readonly { readonly asked: string; readonly reason: string }[];
}
/** The line of code the tool that opens the orders returns. */
const OPENED = 'await page.goto("/orders");';
/** The element the orders page shows its heading in. */
const HEADING = { text: "Orders", locator: 'page.getByRole("heading", { name: "Orders", exact: true })', field: false };
/** The line of code the tool that clicks returns. */
const CLICKED = 'await page.getByRole("button", { name: "Search", exact: true }).click();';

const scenario = (id: string, changes: Partial<Scenario> = {}): Scenario => ({
  id,
  title: `The ${id} scenario`,
  intent: `Verifies ${id}.`,
  kind: "other",
  level: "functional",
  effect: "read",
  case: "nominal",
  application: "shop",
  domain: "orders",
  feature: "listing",
  sources: [{ source: "shop" }],
  data: [{ value: id, from: "made-up" }],
  steps: [{ action: "Open the orders", expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] }],
  ...changes,
});
const plan = (...ids: string[]): Plan => ({ scenarios: ids.map((id) => scenario(id)) });

/** The browser tools of a shop whose search makes an order appear and another go, and whose search field takes the value typed, zzqx when none is given. */
function shopTools(): ToolDefinition[] {
  let page = '- heading "Orders"\n- row "ORD-1057 Lena Brook"';
  const tool = (action: string, execute: (args: { value?: string }) => unknown): ToolDefinition => ({
    name: `shop_${action}`,
    description: action,
    parameters: { type: "object" },
    execute: async (args) => execute(args as { value?: string }),
  });
  return [
    tool("goto", () => ({ url: "/orders", code: OPENED })),
    tool("snapshot", () => ({ page, truncated: false })),
    tool("click", (args) => {
      page = '- heading "Orders"\n- row "ORD-1042 Mira Veldane"';
      // A link named in the call is clicked by its name, such as the one that signs out.
      const named = (args as { target?: { name?: string } }).target?.name;
      return { code: named === undefined ? CLICKED : `await page.getByRole("link", { name: ${JSON.stringify(named)}, exact: true }).click();` };
    }),
    tool("fill", ({ value = "zzqx" }) => {
      // The reference of an account is typed from the environment, as the real tool types it.
      if (typeof value !== "string") return { code: 'await page.getByRole("textbox", { name: "Password", exact: true }).fill(process.env.SHOP_PASSWORD!);' };
      page = `${page}\n- textbox "Search orders": ${value} → page.getByRole("textbox", { name: "Search orders", exact: true })`;
      return { code: `await page.getByRole("textbox", { name: "Search orders", exact: true }).fill(${JSON.stringify(value)});` };
    }),
    tool("select_option", () => ({ code: 'await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Paid");' })),
    tool("check", () => ({ code: 'await page.getByRole("checkbox", { name: "Paid", exact: true }).check();' })),
  ];
}

/** The tools of a base of orders and of a guide; the base finds the order of Mira Veldane, the guide cannot be read. */
function sourceTools(): ToolDefinition[] {
  const tool = (name: string, execute: () => unknown): ToolDefinition => ({
    name,
    description: name,
    parameters: { type: "object" },
    execute: async () => execute(),
  });
  return [
    tool("orders_db_search", () => ({
      rows: [
        { id: "ORD-1042", customer: "Mira  Veldane" },
        { id: 7, note: "", detail: "Long ".repeat(50) },
      ],
    })),
    tool("orders_db_query", () => ({ error: "Unknown column." })),
    tool("guide_read_section", () => ({ error: "No such section." })),
  ];
}

/** What a plan of the shop is checked against, but what the agent saw and read. */
const RULES: Omit<PlanRules, "screens" | "reads"> = {
  sources: ["shop", "orders-db", "guide", "specs"],
  applications: ["shop", "ledger"],
  domains: ["orders"],
  levels: ["functional"],
  secrets: [],
  addresses: ["http://127.0.0.1:8090"],
  review: { review: async () => ({ accepted: true }) },
};

/** What a refusal says, after its reasons, of the scenarios the plan holds. */
const HOLDS = (...ids: string[]) => `The plan holds ${ids.length} ${ids.length === 1 ? "scenario" : "scenarios"}: ${ids.join(", ")}.`;
/** How a refusal ends once the plan holds scenarios, or the call had some the harness has yet to ask about. */
const CORRECT =
  "Next: correct what is refused, and call propose_plan with only the scenarios corrected or added: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.";

/** What the gates say of the scenarios of the shop when nothing was done on its screens. */
const UNEXPLORED = (scenarios: string) =>
  `you did nothing on the screens of shop in this session, and ${scenarios} about it: the harness writes the code of each step from the actions that did it. Open the first address of each scenario with shop_goto, do its steps with the browser tools, then give in actions of each step the numbers their results return in "action", such as "actions": [1, 2] for a step done by the actions 1 and 2.`;
/** What the agent is told of a plan accepted from which the harness took nothing out. */
/** How the result of a plan closed by the agent starts, by how many scenarios it holds. */
const accepted = (count: number) => `The plan was accepted with ${count} ${count === 1 ? "scenario" : "scenarios"}: the agent said the brief is covered.`;
const ACCEPTED = `${accepted(3)}\nNext: answer with one sentence. Call no more tools.`;
/** How the harness asks for more scenarios once it kept some. */
const ASKED = "The plan is not closed yet.";

/** A plan proposal of the shop, whose orders page the agent opened unless told otherwise, and which accepts every plan by default. */
async function proposal(
  changes: Partial<PlanRules> = {},
  opened = true,
): Promise<{ proposal: PlanProposal; screens: ScreenWatch; reads: SourceWatch; journal: Journal }> {
  const journal = new Journal();
  const screens = new ScreenWatch(["shop"], shopTools());
  const reads = new SourceWatch(
    [
      { id: "orders-db", type: "postgresql" },
      { id: "guide", type: "document" },
      { id: "specs", type: "document" },
    ],
    sourceTools(),
    [],
  );
  watched = screens;
  if (opened) await act(screens, "goto");
  const rules: PlanRules = { ...RULES, screens, reads, ...changes };
  return { proposal: new PlanProposal(rules, journal), screens, reads, journal };
}

/** A review that answers once both plans were submitted, so that the two are reviewed at once. */
function slowReview(decision: (plan: TestPlan) => boolean): PlanReview {
  return {
    review: async (submitted) =>
      new Promise((resolve) => setTimeout(() => resolve(decision(submitted) ? { accepted: true } : { accepted: false, reason: "Not this one." }), 20)),
  };
}

/** The screens of the proposal made last, whose actions a plan cites. */
let watched: ScreenWatch | undefined;
/** The plan as the agent submits it: each step cites the first action, then every click done since, when the test names none. */
const cited = (submitted: Plan): SubmittedPlan => {
  const clicks = (watched?.actions("shop") ?? []).filter((action) => action.tool === "click").map((action) => action.number);
  return {
    ...submitted,
    scenarios: submitted.scenarios.map((planned) => ({ ...planned, steps: planned.steps.map((step) => ({ actions: [1, ...clicks], ...step })) })),
  };
};
/** Submits scenarios, and gives what the harness answers, such as its question about what is left to cover. */
const add = (proposal: PlanProposal, submitted: Plan) => proposal.tool().execute(cited(submitted)) as Promise<string | { error: string }>;
/** Where a line of code comes from, as the plan keeps it: the orders of the shop. */
const onOrders = (code: string) => ({ application: "shop", screen: "/orders", code });

/** Submits a plan, then says the brief is covered once the harness asks what is left: the answer is that of the plan closed. */
const submit = async (proposal: PlanProposal, submitted: Plan) => {
  let answer = await add(proposal, submitted);
  // The harness asks what is left, then once whether a plan of what works alone is all the brief asks.
  for (let asks = 0; asks < 2 && typeof answer === "string" && answer.startsWith(ASKED); asks++) answer = await add(proposal, { scenarios: [] });
  return answer;
};
const act = (screens: ScreenWatch, action: string, args: object = {}) =>
  screens
    .tools()
    .find((tool) => tool.name === `shop_${action}`)!
    .execute(args);

describe("the scenarios of a plan, asked until the brief is covered", () => {
  /** What the harness asks once it kept scenarios. */
  const asked = (kept: string[], aside: string[] = []) =>
    [
      `The plan is not closed yet. It holds ${kept.length} ${kept.length === 1 ? "scenario" : "scenarios"}: ${kept.join(", ")}.`,
      ...aside,
      "Does the brief ask a business rule, an information or a behaviour none of these scenarios verifies?",
      'Next: if it does, call propose_plan with only the scenarios to add, each verifying what none above does; if the brief is covered, call propose_plan with "scenarios": []. A scenario that bears the id of one above replaces it.',
    ].join("\n");
  /** A scenario that does and expects what scenario a does, under other words. */
  const again = (id: string) => scenario(id, { data: scenario("a").data, title: "Another title", intent: "Another intent." });
  const identical = (id: string, of = "a") =>
    `Set aside (PLAN-DUPLICATE): scenario ${id} is a duplicate of ${of}. It does the same steps with the same values as ${of}, and expects nothing ${of} does not.`;
  const NOW = "2026-01-05T10:00:00.000Z";
  const now = () => new Date(NOW);
  const step = {
    action: "Open the orders",
    code: [OPENED],
    lines: [onOrders(OPENED)],
    expects: [{ result: "The orders show", shows: ["Orders"], absent: [], elements: [HEADING] }],
  };

  it("keep the scenarios of the plan accepted, with the calls of their steps, for the later sessions to do again", async () => {
    const routes = new KnownRoutes();
    const { proposal: made, screens } = await proposal({ routes });
    assert.equal(routes.tool(screens.tools()), undefined);
    assert.equal(await submit(made, plan("a")), `${accepted(1)}\nNext: answer with one sentence. Call no more tools.`);
    const replay = routes.tool(screens.tools())!;
    assert.ok(replay.description.endsWith("Scenarios known: a (1 step: The a scenario)."));
    assert.deepEqual(await replay.execute({ scenario: "a" }), {
      replayed: [{ step: 1, action: "Open the orders", actions: [2] }],
      last: { url: "/orders", code: OPENED, action: 2, page: '- heading "Orders"\n- row "ORD-1057 Lena Brook"', truncated: false },
    });
  });

  it("keep the scenarios of each call, ask what is left, and close the plan once the agent adds nothing", async () => {
    const { proposal: made, journal } = await proposal({ review: slowReview(() => true) });
    // The calls of one turn are taken one at a time: the second adds to what the first kept.
    const [first, second] = await Promise.all([add(made, plan("a")), add(made, plan("b", "c"))]);
    assert.deepEqual([first, second], [asked(["a"]), asked(["a", "b", "c"])]);
    assert.deepEqual([made.accepted, made.drafted, made.reminder()], [undefined, true, undefined]);
    assert.equal(await add(made, { scenarios: [] }), ACCEPTED);
    // The plan kept holds what the harness wrote: the code of the action each step cites, and the element of each text a screen showed in one.
    assert.deepEqual(made.accepted, { scenarios: ["a", "b", "c"].map((id) => ({ ...scenario(id), steps: [step] })), ended: "covered" });
    assert.deepEqual(
      journal.entries().map((entry) => entry.message),
      ["The harness asked for no more scenarios: the agent said the brief is covered.", "The plan was accepted: a, b, c."],
    );
    // Once a plan is accepted, the session that plans is over: another is refused before it is read.
    assert.deepEqual(await submit(made, plan("x", "y", "z")), { error: made.closed() });
    assert.equal(made.drafted, false);
  });

  it("stop the design when the review refuses the plan closed, and keep nothing after", async () => {
    // A review that fails fails its call alone: the next one is taken.
    let failing = true;
    const review: PlanReview = {
      review: async (submitted) => {
        if (failing) throw new Error("The review failed.");
        return slowReview(() => false).review(submitted);
      },
    };
    const { proposal: made } = await proposal({ review });
    await add(made, plan("a", "b", "c"));
    await assert.rejects(add(made, { scenarios: [] }), /The review failed\./);
    failing = false;
    const refused = { error: "The plan was refused: Not this one. The design is stopped; call no more tools." };
    assert.deepEqual(await submit(made, plan("a", "b", "c")), refused);
    assert.deepEqual(await submit(made, plan("x")), refused);
    assert.deepEqual([made.accepted, made.refused, made.reminder(), made.drafted], [undefined, "Not this one.", undefined, false]);
  });

  it("refuse a plan without a scenario, keep as many as the brief takes, and replace a scenario by the one that bears its id", async () => {
    const { proposal: made } = await proposal();
    assert.deepEqual(await add(made, { scenarios: [] }), {
      error:
        "Refused (PLAN-COUNT): the plan holds no scenario. Give one scenario at least, for what the brief is about; or, when no test can do what the brief asks, say so: give in uncovered what it asks and why, with no scenario.\nNothing else was refused.",
    });
    assert.equal(await add(made, plan("a", "b")), asked(["a", "b"]));
    // The scenario b is submitted again, changed: it takes the place of the first.
    assert.equal(await add(made, { scenarios: [scenario("b", { title: "Changed" })] }), asked(["a", "b"]));
    assert.equal(await add(made, { scenarios: [] }), `${accepted(2)}\nNext: answer with one sentence. Call no more tools.`);
    assert.deepEqual(
      made.accepted!.scenarios.map((kept) => kept.title),
      ["The a scenario", "Changed"],
    );
  });

  it("accept a plan without a scenario that says why no test can do what the brief asks, once asked to plan an application at a time", async () => {
    const { proposal: made, journal } = await proposal();
    const uncovered = [{ asked: "Change the address of a customer.", reason: "No screen of shop offers to edit an address." }];
    // The agent may have given up on a brief too broad to plan at once: it is asked, once, to plan one application first.
    assert.equal(
      await add(made, { scenarios: [], uncovered }),
      [
        "The plan is not closed yet. It holds no scenario, and says that no test can do what the brief asks.",
        "A brief about several applications is often too broad to plan at once. Plan first the scenarios of one of them (shop, ledger), from what you explored of it, then those of the next: each call adds to the plan.",
        "Next: call propose_plan with the scenarios of one application. If no test can do any of what the brief asks, call propose_plan with no scenario and the same uncovered again: that confirms it, and closes the plan.",
      ].join("\n"),
    );
    assert.equal(
      await add(made, { scenarios: [], uncovered }),
      "The plan was accepted with 0 scenarios: the agent said no test can do what the brief asks.\nNext: answer with one sentence. Call no more tools.",
    );
    assert.deepEqual(made.accepted, { scenarios: [], uncovered, ended: "none" });
    assert.deepEqual(
      journal.entries().map((entry) => `${entry.level}: ${entry.message}`),
      [
        "info: The agent closed a plan with no scenario; it was asked once to plan the applications one at a time.",
        "error: The plan does not cover what the brief asks: Change the address of a customer. No screen of shop offers to edit an address.",
        "info: The harness asked for no more scenarios: the agent said no test can do what the brief asks.",
        "info: The plan was accepted: no scenario.",
      ],
    );
  });

  it("ask, for a plan of one application without a scenario, to plan it one screen at a time", async () => {
    const { proposal: made } = await proposal({ applications: ["shop"] });
    const uncovered = [{ asked: "Change the address of a customer.", reason: "No screen of shop offers to edit an address." }];
    assert.match(
      (await add(made, { scenarios: [], uncovered })) as string,
      /\nPlan first the scenarios of what you explored of shop, one screen at a time: each call adds to the plan\.\n/,
    );
  });

  it("bound no text of a plan by its length: what the brief asks and why no test does it are told whole", async () => {
    const { proposal: made } = await proposal();
    assert.doesNotMatch(JSON.stringify(made.tool().parameters), /maxLength/);
    const asked = `Change the address of a customer, ${"and of each of the people insured with it, ".repeat(8)}from the profile.`;
    const uncovered = Array.from({ length: 6 }, (_, index) => ({ asked: `${asked} ${String(index)}`, reason: "No screen of shop offers to edit an address." }));
    await add(made, { scenarios: [], uncovered });
    await add(made, { scenarios: [], uncovered });
    assert.deepEqual(made.accepted?.uncovered, uncovered);
  });

  it("close a plan of one scenario with it, once the session of the agent ended without another", async () => {
    const { proposal: made, journal } = await proposal();
    await made.close();
    assert.equal(made.accepted, undefined);
    assert.equal(await add(made, plan("a")), asked(["a"]));
    await made.close();
    assert.deepEqual([made.accepted!.scenarios.length, made.accepted!.ended], [1, "session-end"]);
    assert.equal(journal.entries()[0]!.message, "The harness asked for no more scenarios: the agent ended its session without another scenario.");
  });

  it("set aside a scenario a test of the repository already covers, and name that test", async () => {
    const path = "apps/shop/tests/orders/listing/list-orders.spec.ts";
    const written = {
      application: "shop",
      data: scenario("a").data.map((entry) => entry.value),
      steps: [{ does: [OPENED, ""], shows: ["Orders"], absent: [] }],
    };
    const { proposal: made, journal } = await proposal({
      now,
      existing: [{ path, verified: written, described: "Open the orders", writes: [], visual: false, opens: [] }],
    });
    const told = (await add(made, { scenarios: [scenario("a"), scenario("d")] })) as string;
    assert.ok(
      told.includes(
        `Set aside (PLAN-EXISTING): scenario a is a duplicate of ${path}. The test ${path} already does the same steps with the same values, and expects all it expects.`,
      ),
      told,
    );
    assert.equal(
      journal.entries()[0]!.message,
      `The scenario a was set aside as a duplicate of ${path}, by the harness (PLAN-EXISTING): The test ${path} already does the same steps with the same values, and expects all it expects.`,
    );
    await add(made, { scenarios: [] });
    assert.deepEqual(
      [made.accepted!.scenarios.map((kept) => kept.id), made.accepted!.setAside?.map((aside) => [aside.id, aside.duplicates])],
      [["d"], [["a", path]]],
    );
  });

  it("ask the judge about a scenario alone when the repository has tests, and set it aside as a duplicate of the test the judge names", async () => {
    const path = "apps/shop/tests/orders/listing/find-order.spec.ts";
    const written = { application: "shop", data: ["Veldane"], steps: [{ does: ["Search"], shows: ["ORD-1042"], absent: [] }] };
    const asked: (readonly string[])[] = [];
    const judge: DuplicateJudge = {
      judge: async (kept, candidates) => {
        asked.push([...kept.map((item) => `${item.id}: ${item.text}`), ...candidates.map((item) => item.id)]);
        return [{ id: "a", of: path, reason: "The test already opens the orders and reads their heading." }];
      },
    };
    const { proposal: made } = await proposal({
      now,
      judge,
      existing: [{ path, verified: written, described: "Find an order", writes: [], visual: false, opens: [] }],
    });
    const told = (await add(made, { scenarios: [scenario("a")] })) as string;
    assert.deepEqual(asked, [[`${path}: Find an order`, "a"]]);
    assert.ok(
      told.includes(`Set aside (plan reviewer): scenario a is a duplicate of ${path}. The test already opens the orders and reads their heading.`),
      told,
    );
  });

  it("set aside, by the code, a scenario that does what another does and expects no more, and tell the agent and the plan who decided and why", async () => {
    const { proposal: made, journal } = await proposal({ now });
    // Scenario b expects less than a at the same step, and c the same under other words: neither verifies anything a does not.
    const less = scenario("b", { data: scenario("a").data, steps: [{ action: "Open the orders", expects: [] }] });
    assert.equal(await add(made, { scenarios: [scenario("a"), less, scenario("d")] }), asked(["a", "d"], [identical("b")]));
    // A scenario that expects more than one kept, or enters another value, is another test.
    const more = scenario("e", {
      data: scenario("a").data,
      steps: [{ action: "Open the orders", expects: [{ result: "The orders show", shows: ["Orders", "ORD-1057 Lena Brook"], absent: [] }] }],
    });
    assert.equal(await add(made, { scenarios: [more, again("c")] }), asked(["a", "d", "e"], [identical("c")]));
    assert.equal(await add(made, { scenarios: [] }), ACCEPTED);
    const aside = (id: string, title: string, intent: string) => ({
      id,
      title,
      intent,
      duplicates: "a",
      origin: { by: "harness", check: "PLAN-DUPLICATE" },
      reason: "It does the same steps with the same values as a, and expects nothing a does not.",
      at: NOW,
    });
    assert.deepEqual(made.accepted!.setAside, [aside("b", "The b scenario", "Verifies b."), aside("c", "Another title", "Another intent.")]);
    assert.equal(
      journal.entries()[0]!.message,
      "The scenario b was set aside as a duplicate of a, by the harness (PLAN-DUPLICATE): It does the same steps with the same values as a, and expects nothing a does not.",
    );
  });

  it("close a plan that is full, and leave out the scenarios of the call it has no room for", async () => {
    const full = "the plan holds as many scenarios as it may.";
    const over = "Next: answer with one sentence. Call no more tools.";
    const { proposal: made, journal } = await proposal({ maxScenarios: 2 });
    assert.equal(
      await add(made, plan("a", "b", "c")),
      [`The plan was accepted with 2 scenarios: ${full}`, "Left out, the plan having no room for them: c.", over].join("\n"),
    );
    assert.deepEqual([made.accepted!.scenarios.map((kept) => kept.id), made.accepted!.ended], [["a", "b"], "full"]);
    assert.deepEqual(
      journal.entries().map((entry) => entry.message),
      ["The plan is full at 2, and had no room for: c.", `The harness asked for no more scenarios: ${full}`, "The plan was accepted: a, b."],
    );
    // A plan filled by its last scenario is closed without a word of room: nothing was left out.
    const filled = await proposal({ maxScenarios: 2 });
    assert.equal(await add(filled.proposal, plan("a")), asked(["a"]));
    assert.equal(await add(filled.proposal, plan("b")), [`The plan was accepted with 2 scenarios: ${full}`, over].join("\n"));
    // An agent that adds nothing to a plan with room left says the brief is covered, as without a bound.
    const roomy = await proposal({ maxScenarios: 5 });
    await add(roomy.proposal, plan("a"));
    await add(roomy.proposal, { scenarios: [] });
    assert.equal(roomy.proposal.accepted!.ended, "covered");
  });

  it("set aside a scenario an earlier round of the design planned, whatever became of its test, and tell the judge of those rounds", async () => {
    const calls: string[][] = [];
    const judge: DuplicateJudge = {
      judge: async (kept) => {
        calls.push(kept.map((item) => item.id));
        return [];
      },
    };
    const verified = {
      application: "shop",
      data: scenario("a").data.map((entry) => entry.value),
      steps: [{ does: [OPENED, ""], shows: ["Orders"], absent: [] }],
    };
    const { proposal: made, journal } = await proposal({ now, judge, earlier: [{ id: "list-orders", verified, described: "Open the orders" }] });
    const reason = "An earlier round of this design planned list-orders, which does the same steps with the same values, and expects all it expects.";
    const told = (await add(made, { scenarios: [scenario("a"), scenario("d")] })) as string;
    assert.ok(told.includes(`Set aside (PLAN-EARLIER): scenario a is a duplicate of list-orders. ${reason}`), told);
    assert.equal(journal.entries()[0]!.message, `The scenario a was set aside as a duplicate of list-orders, by the harness (PLAN-EARLIER): ${reason}`);
    assert.deepEqual(calls, [["list-orders"]]);
    await add(made, { scenarios: [] });
    assert.deepEqual(
      [made.accepted!.scenarios.map((kept) => kept.id), made.accepted!.setAside?.map((aside) => [aside.id, aside.duplicates, aside.origin])],
      [["d"], [["a", "list-orders", { by: "harness", check: "PLAN-EARLIER" }]]],
    );
  });

  it("close the plan of a later round that holds no scenario as covered: the tests already written do what the brief asks", async () => {
    const { proposal: made, journal } = await proposal({ later: true });
    assert.equal(
      await add(made, { scenarios: [] }),
      "The plan was accepted with 0 scenarios: the agent said the brief is covered.\nNext: answer with one sentence. Call no more tools.",
    );
    assert.deepEqual(made.accepted, { scenarios: [], ended: "covered" });
    assert.deepEqual(
      journal.entries().map((entry) => `${entry.level}: ${entry.message}`),
      ["info: The harness asked for no more scenarios: the agent said the brief is covered.", "info: The plan was accepted: no scenario."],
    );
  });

  it("answer duplicates in a row by degrees: tell the first, say at the second that the brief may be covered, and ask for no more at the third", async () => {
    const { proposal: made } = await proposal();
    const hint =
      'Reminder: the scenarios you last submitted were duplicates. Once every case of the brief has its scenario, say so: call propose_plan with "scenarios": [].';
    assert.equal(await add(made, { scenarios: [scenario("a"), again("b")] }), asked(["a"], [identical("b")]));
    assert.equal(await add(made, { scenarios: [again("c")] }), asked(["a"], [identical("c"), hint]));
    // A scenario kept in between starts the count again.
    assert.equal(await add(made, plan("d")), asked(["a", "d"]));
    assert.equal(await add(made, { scenarios: [again("e"), again("f")] }), asked(["a", "d"], [identical("e"), identical("f"), hint]));
    assert.equal(
      await add(made, { scenarios: [again("g")] }),
      [
        "The plan was accepted with 2 scenarios: the scenarios last submitted were duplicates, and the agent has nothing new to verify.",
        identical("g"),
        "Next: answer with one sentence. Call no more tools.",
      ].join("\n"),
    );
    assert.deepEqual([made.accepted!.ended, made.accepted!.setAside!.length], ["exhausted", 5]);
  });

  it("ask the judge about the scenarios the code let through, keep of its answer what names one of them and a scenario before it, and go on without it when it fails", async () => {
    const calls: unknown[] = [];
    const answers: (JudgedDuplicate[] | Error | string)[] = [
      [
        { id: "c", of: "a", reason: "Both open the orders and read their heading." },
        { id: "c", of: "b", reason: "Said twice." },
        { id: "a", of: "c", reason: "Names a scenario after it." },
        { id: "zz", of: "a", reason: "Names no scenario." },
      ],
      new Error("no answer"),
      [
        { id: "e", of: "b", reason: "Same as b." },
        { id: "f", of: "e", reason: "Same as e." },
      ],
      "down",
    ];
    const judge: DuplicateJudge = {
      judge: async (kept, candidates) => {
        calls.push([kept.map((item) => item.id), candidates.map((item) => item.id)]);
        const answer = answers.shift()!;
        if (!Array.isArray(answer)) throw answer;
        return answer;
      },
    };
    const { proposal: made, journal } = await proposal({ judge, now });
    // One scenario alone has nothing to be compared with, and one the code set aside is not asked about.
    assert.equal(await add(made, { scenarios: [scenario("a"), again("x")] }), asked(["a"], [identical("x")]));
    const byJudge = "Set aside (plan reviewer): scenario c is a duplicate of a. Both open the orders and read their heading.";
    assert.equal(await add(made, plan("b", "c")), asked(["a", "b"], [byJudge]));
    assert.equal(await add(made, plan("d")), asked(["a", "b", "d"]));
    // A scenario the judge finds the duplicate of one it sets aside is the duplicate of the one kept.
    const chained = [
      "Set aside (plan reviewer): scenario e is a duplicate of b. Same as b.",
      "Set aside (plan reviewer): scenario f is a duplicate of b. Same as e.",
    ];
    assert.equal(await add(made, plan("e", "f", "g")), asked(["a", "b", "d", "g"], chained));
    assert.equal(await add(made, plan("h")), asked(["a", "b", "d", "g", "h"]));
    assert.deepEqual(calls, [
      [["a"], ["b", "c"]],
      [["a", "b"], ["d"]],
      [
        ["a", "b", "d"],
        ["e", "f", "g"],
      ],
      [["a", "b", "d", "g"], ["h"]],
    ]);
    assert.equal(journal.entries().at(-1)!.message, "The review of the plan for duplicates failed, and the plan goes on without it: down");
    await made.close();
    assert.deepEqual(made.accepted!.setAside![1], {
      id: "c",
      title: "The c scenario",
      intent: "Verifies c.",
      duplicates: "a",
      origin: { by: "agent", role: "plan-reviewer" },
      reason: "Both open the orders and read their heading.",
      at: NOW,
    });
    assert.deepEqual(
      journal
        .entries()
        .map((entry) => `${entry.level}: ${entry.message}`)
        .slice(1, 6),
      [
        "info: The harness left out an answer of the plan reviewer: c as a duplicate of b.",
        "info: The harness left out an answer of the plan reviewer: a as a duplicate of c.",
        "info: The harness left out an answer of the plan reviewer: zz as a duplicate of a.",
        "info: The scenario c was set aside as a duplicate of a, by the plan reviewer: Both open the orders and read their heading.",
        "error: The review of the plan for duplicates failed, and the plan goes on without it: no answer",
      ],
    );
    // What the judge reads of a scenario: what it is, what it enters, and each step with what it expects.
    const read: string[] = [];
    const reader: DuplicateJudge = { judge: async (kept) => (read.push(...kept.map((item) => item.text)), []) };
    const { proposal: other } = await proposal({ judge: reader });
    const gone = scenario("a", {
      steps: [
        { action: "Open the orders", expects: [{ result: "The orders show", shows: ["Orders"], absent: ["ORD-1057 Lena Brook"] }] },
        { action: "Wait", expects: [] },
      ],
    });
    await add(other, { scenarios: [gone, scenario("b", { data: [] })] });
    await add(other, plan("c"));
    assert.deepEqual(read, [
      'The a scenario (nominal, shop). Verifies a.\nEnters: "a"\n1. Open the orders -> The orders show; shows "Orders"; no longer shows "ORD-1057 Lena Brook"\n2. Wait',
      'The b scenario (nominal, shop). Verifies b.\n1. Open the orders -> The orders show; shows "Orders"',
    ]);
  });
});

describe("the gates of a plan", () => {
  const found = { result: "The order of Mira Veldane shows", shows: ["ORD-1042"], absent: [] };
  const functional = (id: string, changes: Partial<Scenario> = {}) =>
    scenario(id, {
      kind: "functional",
      level: "functional",
      effect: "read",
      steps: [
        { action: "Open the orders", expects: [] },
        { action: "Search the orders of Veldane", expects: [found] },
      ],
      ...changes,
    });

  it("refuse, all at once and each with its code, a plan without a negative functional scenario and expects that name no text", async () => {
    const { proposal: made, journal } = await proposal();
    const empty = { result: "Something shows", shows: [], absent: [] };
    const submitted = {
      scenarios: [
        functional("a", { steps: [{ action: "Open the orders", expects: [empty] }] }),
        functional("b", { steps: [{ action: "Open the orders", expects: [] }] }),
        scenario("c", { kind: "visual", case: "negative" }),
      ],
    };
    // A visual scenario that is negative verifies nothing of what the application answers.
    assert.deepEqual(await submit(made, submitted), {
      error: [
        'Refused (PLAN-NEGATIVE): no functional scenario of the level functional is negative. One must verify what the application answers when the input matches nothing, is wrong or is forbidden; set its case to "negative".',
        "Refused (PLAN-EXPECT): expect 1.1 of scenario a names no text. Give in shows the exact text the screen displays after the action, or in absent the text it no longer displays, as you read it: a name, a number, a message.",
        "Refused (PLAN-EXPECT): no step of scenario b has an expect. Give in shows the exact text the screen displays after the action, or in absent the text it no longer displays, as you read it: a name, a number, a message.",
        "Nothing else was refused.",
        HOLDS("c"),
        CORRECT,
      ].join("\n"),
    });
    assert.deepEqual(
      journal.entries().map((entry) => entry.message.split(":")[0]),
      [
        "[PLAN-NEGATIVE] The plan was refused by the harness",
        "[PLAN-EXPECT] The plan was refused by the harness",
        "[PLAN-EXPECT] The plan was refused by the harness",
        "The plan takes from the refused call what the gates refused nothing in",
      ],
    );
    assert.equal(
      made.reminder(),
      'You stopped before the end. The plan was last refused for: PLAN-NEGATIVE, PLAN-EXPECT.\nNext: correct what was refused and call propose_plan with those scenarios alone, or call propose_plan with "scenarios": [] to close the plan with those it holds.',
    );
  });

  it("ask no negative scenario of functional scenarios of another level, such as those of a smoke pass", async () => {
    const { proposal: made } = await proposal({ levels: ["smoke"] });
    const smoke = (id: string) => functional(id, { level: "smoke", steps: [{ action: "Open the orders", expects: [{ ...found, shows: ["Orders"] }] }] });
    assert.match((await add(made, { scenarios: [smoke("a"), smoke("b")] })) as string, /^The plan is not closed yet\. It holds 2 scenarios: a, b\./);
    // Nor is it asked, before it is closed, what the application answers to a wrong input.
    assert.equal(await add(made, { scenarios: [] }), `${accepted(2)}\nNext: answer with one sentence. Call no more tools.`);
  });

  it("ask no negative functional scenario of a plan of a later round, which adds to those of the rounds before", async () => {
    const { proposal: made } = await proposal({ later: true });
    const empty = { result: "Something shows", shows: [], absent: [] };
    const submitted = {
      scenarios: [
        functional("a", { steps: [{ action: "Open the orders", expects: [empty] }] }),
        functional("b", { steps: [{ action: "Open the orders", expects: [] }] }),
      ],
    };
    const { error } = (await submit(made, submitted)) as { error: string };
    assert.deepEqual(
      error.split("\n").map((line) => line.split(":")[0]),
      ["Refused (PLAN-EXPECT)", "Refused (PLAN-EXPECT)", "Nothing else was refused."],
    );
  });

  it("take what the page shows once an address is opened as the result of that action", async () => {
    const { proposal: made } = await proposal();
    // The only action is the address opened: a scenario that expects what the page then shows expects a result.
    const opened = functional("a", {
      data: [],
      steps: [{ action: "Open the orders", actions: [1], expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] }],
    });
    assert.equal(await submit(made, { scenarios: [opened, scenario("b"), scenario("c")] }), ACCEPTED);
  });

  it("refuse a functional scenario whose texts no action of the agent made appear or go, until one did", async () => {
    const { proposal: made, screens } = await proposal();
    const submitted = {
      scenarios: [
        functional("a"),
        functional("b", {
          case: "negative",
          data: [{ value: "zzqx", from: "made-up" }],
          steps: [{ action: "Search the orders of Veldane", expects: [{ result: "The other order goes", shows: [], absent: ["ORD-1057"] }] }],
        }),
        scenario("c"),
      ],
    };
    assert.equal(
      made.reminder(),
      "You stopped before the end. No plan is accepted yet.\nNext: read what the brief is about and do it once on the screens, then call propose_plan.",
    );
    await act(screens, "goto");
    const refused = (await submit(made, submitted)) as { error: string };
    assert.deepEqual(
      refused.error.split("\n").map((line) => line.split(/ expects|, expect /)[0]),
      [
        "Refused (PLAN-RESULT): no text scenario a",
        "Refused (PLAN-RESULT): no text scenario b",
        "Refused (PLAN-SHOWN): scenario a",
        "Nothing else was refused.",
        HOLDS("c"),
        CORRECT,
      ],
    );
    assert.match(
      refused.error,
      /after an action of yours on shop\. Do its steps with shop_goto, shop_fill and shop_click, read what the page shows once opened and what each result says appeared and went, and expect that\./,
    );
    await act(screens, "click");
    assert.equal(await submit(made, submitted), ACCEPTED);
    assert.equal(made.reminder(), undefined);
  });

  it("hold a scenario of an application without a user interface, or of another kind, to none of the screens, and one functional scenario to no negative one", async () => {
    const { proposal: made, reads } = await proposal();
    await reads.tools()[0]!.execute({});
    // The text an application without a user interface no longer shows is one a tool returned.
    const gone = { result: "The order of Mira Veldane goes", shows: [], absent: ["Mira Veldane"] };
    const submitted = {
      scenarios: [
        functional("a", {
          application: "ledger",
          steps: [
            { action: "Open the orders", expects: [found] },
            { action: "Cancel the order", expects: [gone] },
          ],
        }),
        scenario("b", { steps: [{ action: "Open the orders", expects: [] }] }),
        scenario("c"),
      ],
    };
    const unread = {
      ...submitted,
      scenarios: [
        functional("a", { application: "ledger", steps: [{ action: "Open the orders", expects: [{ ...found, shows: ["ORD-2001"] }] }] }),
        ...submitted.scenarios.slice(1),
      ],
    };
    assert.deepEqual(await submit(made, unread), {
      error: [
        'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "ORD-2001", which nothing you read in this session showed. Copy the text as a tool of a source gives it.',
        "Nothing else was refused.",
        HOLDS("b", "c"),
        CORRECT,
      ].join("\n"),
    });
    assert.equal(await submit(made, submitted), ACCEPTED);
  });

  it("refuse the value of a declared variable wherever the plan holds it", async () => {
    const { proposal: made } = await proposal({ secrets: [{ variable: "SHOP_PASSWORD", value: "s3cret-pass" }] });
    const steps = [{ action: "Sign in", expects: [{ result: "Signed in as s3cret-pass", shows: ["Orders"], absent: [] }] }];
    assert.deepEqual(
      await submit(made, { scenarios: [scenario("a", { steps }), scenario("b", { data: [{ value: "s3cret-pass", from: "made-up" }] }), scenario("c")] }),
      {
        error: [
          "Refused (PLAN-SECRET): the plan holds the value of SHOP_PASSWORD. Leave it out; a test reads it with process.env.SHOP_PASSWORD.",
          "Nothing else was refused.",
          HOLDS("c"),
          CORRECT,
        ].join("\n"),
      },
    );
  });

  it("refuse an expected text that holds an address of the configuration, which no test may hold", async () => {
    const { proposal: made } = await proposal();
    const footer = "BACKEND: http://127.0.0.1:8090";
    const steps = [{ action: "Open the orders", expects: [{ result: "The orders show", shows: ["Orders"], absent: [footer] }] }];
    const refused = (await submit(made, { scenarios: [scenario("a", { steps }), scenario("b"), scenario("c")] })) as { error: string };
    assert.equal(
      refused.error.split("\n")[0],
      `Refused (PLAN-ADDRESS): scenario a, expect 1.1, names "${footer}", which holds http://127.0.0.1:8090, an address of the configuration: no test may hold a host. Leave this text out, and expect another text the screen showed after the step, such as a heading, a row or a message.`,
    );
  });

  it("take as a value the application gave one the address a click led to holds, and not one of an address the agent opened itself", async () => {
    const tool = (action: string): ToolDefinition => ({
      name: `shop_${action}`,
      description: action,
      parameters: { type: "object" },
      execute: async () => {
        if (action === "snapshot") return { page: '- heading "Orders"', truncated: false };
        return action === "goto" ? { url: "http://shop.test/orders/typed-41", code: OPENED } : { url: "http://shop.test/orders/k9z7q", code: CLICKED };
      },
    });
    const screens = new ScreenWatch(["shop"], ["goto", "snapshot", "fill", "click", "select_option", "check"].map(tool));
    const { proposal: made } = await proposal({ screens }, false);
    await act(screens, "goto");
    const opening = (value: string) => plan("a").scenarios.map((planned) => ({ ...planned, data: [{ value, from: "shop" }] }));
    // The identifier of the order is in no line of a screen: before the click, nothing gave it.
    assert.match(
      ((await submit(made, { scenarios: opening("k9z7q") })) as { error: string }).error,
      /^Refused \(PLAN-DATA\): no result of shop showed "k9z7q" in this session\./,
    );
    await act(screens, "click");
    assert.match(
      ((await submit(made, { scenarios: opening("typed-41") })) as { error: string }).error,
      /^Refused \(PLAN-DATA\): no result of shop showed "typed-41" in this session\./,
    );
    assert.match((await submit(made, { scenarios: opening("k9z7q") })) as string, /^The plan was accepted with 1 scenario/);
    assert.equal(new ScreenWatch([], []).reached("shop", "k9z7q"), false);
  });

  it("refuse a step whose action left the screens of its application for an address of the configuration, once for the action", async () => {
    const elsewhere = 'await page.goto("http://127.0.0.1:8090/swagger-ui/index.html");';
    const tool = (action: string): ToolDefinition => ({
      name: `shop_${action}`,
      description: action,
      parameters: { type: "object" },
      execute: async () => (action === "snapshot" ? { page: '- heading "Orders"', truncated: false } : action === "goto" ? { code: elsewhere } : {}),
    });
    const screens = new ScreenWatch(["shop"], ["goto", "snapshot", "fill", "click", "select_option", "check"].map(tool));
    const { proposal: made } = await proposal({ screens }, false);
    await act(screens, "goto");
    const refused = (await submit(made, plan("a"))) as { error: string };
    assert.equal(
      refused.error,
      `Refused (PLAN-ADDRESS): scenario a, step 1, cites the action 1 (${elsewhere}), which holds http://127.0.0.1:8090, an address of the configuration: a test of shop acts on the screens of shop alone, reached by a path relative to its base URL. Do the step on those screens, opened with shop_goto and a path such as "/orders", and cite those actions; say in uncovered what only another address offers.\nNothing else was refused.`,
    );
  });

  it("keep what the agent says the brief asks and the application does not allow, and say it in the journal", async () => {
    const { proposal: made, journal } = await proposal();
    const uncovered = [{ asked: "Change the address of a customer.", reason: "No screen of shop offers to edit an address." }];
    assert.equal(await submit(made, { ...plan("a", "b", "c"), uncovered }), ACCEPTED);
    assert.deepEqual(made.accepted!.uncovered, uncovered);
    assert.deepEqual(
      journal.entries().filter((entry) => entry.level === "error"),
      [
        {
          level: "error",
          message: "The plan does not cover what the brief asks: Change the address of a customer. No screen of shop offers to edit an address.",
        },
      ],
    );
    // A plan that covers the brief says nothing of it, with or without an empty list.
    for (const covered of [{}, { uncovered: [] }]) {
      const { proposal: whole } = await proposal();
      assert.equal(await submit(whole, { ...plan("a", "b", "c"), ...covered }), ACCEPTED);
      assert.equal("uncovered" in whole.accepted!, false);
    }
    // What it says holds no secret either.
    const { proposal: secret } = await proposal({ secrets: [{ variable: "SHOP_PASSWORD", value: "s3cret-pass" }] });
    const told = (await submit(secret, { ...plan("a", "b", "c"), uncovered: [{ asked: "Sign in.", reason: "The password s3cret-pass is refused." }] })) as {
      error: string;
    };
    assert.match(told.error, /^Refused \(PLAN-SECRET\): the plan holds the value of SHOP_PASSWORD\./);
    // Its scenarios hold none, and are kept; what it says no test can do is not.
    assert.match(told.error, /\nThe plan holds 3 scenarios: a, b, c\.\n/);
    assert.equal(await submit(secret, { scenarios: [] }), ACCEPTED);
    assert.equal("uncovered" in secret.accepted!, false);
  });

  it("keep the scenarios of a refused call they refuse nothing in, and take next only those corrected: the plan accepted holds them all", async () => {
    const { proposal: made } = await proposal();
    const uncovered = [{ asked: "Change the address of a customer.", reason: "No screen of shop offers to edit an address." }];
    const refused = (await add(made, { scenarios: [scenario("a", { level: "business" }), scenario("b"), scenario("c")], uncovered })) as { error: string };
    assert.deepEqual(refused.error.split("\n"), [
      "Refused (PLAN-LEVEL): scenario a is of the level business, which this plan is not asked for. The levels asked: functional. Give it one of them, or leave the scenario out and say so in uncovered.",
      "Nothing else was refused.",
      HOLDS("b", "c"),
      CORRECT,
    ]);
    assert.equal(made.drafted, true);
    assert.match((await add(made, { scenarios: [scenario("a")] })) as string, /^The plan is not closed yet\. It holds 3 scenarios: b, c, a\./);
    assert.equal(await add(made, { scenarios: [] }), ACCEPTED);
    assert.deepEqual(
      made.accepted!.scenarios.map((kept) => kept.id),
      ["b", "c", "a"],
    );
    // What the refused call said no test can do stands, though no later call said it again.
    assert.deepEqual(made.accepted!.uncovered, uncovered);
  });

  it("tell only the first error of a reason refused three times, and stop the design at the sixth plan they refuse", async () => {
    const { proposal: made, journal } = await proposal();
    const twice = { scenarios: [scenario("a"), scenario("a"), scenario("b"), scenario("b")] };
    const idError = "Refused (PLAN-ID): the id a is given to several scenarios. Give each scenario its own id.";
    const told = [];
    for (let at = 0; at < 6; at += 1) told.push(((await submit(made, twice)) as { error: string }).error);
    const both = `${idError}\nRefused (PLAN-ID): the id b is given to several scenarios. Give each scenario its own id.\nNothing else was refused.`;
    // The same scenarios again, with no browser action since, are told so once.
    const same =
      "These scenarios are those of the call refused last, and no browser action was done since: the same refusals hold. Do with the browser tools what they name, or leave the scenarios out and say why in uncovered.";
    assert.deepEqual(told.slice(0, 5), [
      both,
      `${same}\n${both}`,
      `Third refusal for the same reason. Do this:\n${idError}`,
      `Fourth refusal for the same reason. Do this:\n${idError}`,
      `Fifth refusal for the same reason. Do this:\n${idError}`,
    ]);
    assert.equal(told[5], "The plan was refused: the harness refused 6 plans, the last one for PLAN-ID. The design is stopped; call no more tools.");
    assert.deepEqual([made.refused, made.reminder()], ["the harness refused 6 plans, the last one for PLAN-ID.", undefined]);
    assert.equal(
      journal.entries().at(-1)!.message,
      "The plan was refused: the harness refused 6 plans, the last one for PLAN-ID. The design stops; no test is written.",
    );
    assert.deepEqual(await submit(made, plan("x", "y", "z")), { error: told[5] });
  });

  it("close the plan with the scenarios it holds when six calls in a row are refused, and count the refusals again from each call kept", async () => {
    const { proposal: made, journal } = await proposal();
    const twice = { scenarios: [scenario("c"), scenario("c")] };
    // Five refusals, a call kept, then five more: none of the two runs of refusals reaches six.
    for (let at = 0; at < 5; at += 1) await add(made, twice);
    assert.equal(typeof (await add(made, plan("a"))), "string");
    for (let at = 0; at < 5; at += 1) assert.ok("error" in ((await add(made, twice)) as object));
    assert.equal(made.accepted, undefined);
    // The sixth in a row closes the plan with what it holds: the scenario kept is not lost.
    const closed = await add(made, twice);
    assert.match(
      closed as string,
      /^The plan was accepted with 1 scenario: the harness refused the scenarios last submitted, time after time, and kept those the plan held\./,
    );
    assert.deepEqual([made.accepted!.scenarios.map((kept) => kept.id), made.accepted!.ended, made.refused], [["a"], "refused", undefined]);
    assert.ok(
      journal
        .entries()
        .some((entry) => entry.message === "The harness refused 6 calls in a row, the last one for PLAN-ID: the plan is closed with the scenarios it holds."),
    );
  });

  it("name the application that showed a value cited from another source", async () => {
    const { proposal: made, screens, reads } = await proposal({}, false);
    await reads.tools()[0]!.execute({});
    await act(screens, "goto");
    const cited = scenario("a", { sources: [{ source: "orders-db" }, { source: "shop" }], data: [{ value: "Lena Brook", from: "orders-db" }] });
    assert.match(
      ((await submit(made, { scenarios: [cited] })) as { error: string }).error,
      /Refused \(PLAN-DATA\): no result of orders-db showed "Lena Brook" in this session, and shop did: give it from "shop", the source that showed it\./,
    );
  });

  it("tell a test account given as data apart from a value its source never showed", async () => {
    const { proposal: made, screens } = await proposal({ accounts: ["demo"] }, false);
    await act(screens, "goto");
    const cited = scenario("a", { data: [{ value: "demo", from: "shop" }] });
    assert.match(
      ((await submit(made, { scenarios: [cited] })) as { error: string }).error,
      /Refused \(PLAN-DATA\): "demo" is the name of a test account, not a value the test enters: the actions that sign in give the account by its reference, and the test reads its credentials from the environment\. Leave it out of data\./,
    );
  });

  it("refuse a source cited and never read, a value its source never showed, and a text no tool showed, until they were", async () => {
    const { proposal: made, screens, reads } = await proposal({}, false);
    const [search, query, guide] = reads.tools();
    const data = [
      { value: "Veldane", from: "orders-db" },
      { value: "Lena Brook", from: "shop" },
      { value: "zzqx", from: "made-up" },
      { value: "Mira", from: "specs" },
      { value: "42", from: "orders-db" },
    ];
    const steps = [
      {
        action: "Search for zzqx",
        expects: [{ result: "Nothing matches", shows: ["No order matches zzqx", "zzqx", "Orders"], absent: ["ORD-1057", "Lena", "Gone"] }],
      },
    ];
    const submitted = {
      scenarios: [
        scenario("a", { sources: [{ source: "orders-db" }, { source: "guide" }, { source: "shop" }, { source: "shop" }, { source: "specs" }], data, steps }),
        scenario("b"),
        scenario("c", { steps: [{ action: "Go to the orders page", expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] }] }),
      ],
    };
    // A call that failed read nothing.
    await query!.execute({});
    await guide!.execute({});
    assert.deepEqual(((await submit(made, submitted)) as { error: string }).error.split("\n"), [
      "Refused (PLAN-READ): scenario a cites orders-db, and you have read nothing of it. Call orders_db_search first.",
      "Refused (PLAN-READ): scenario a cites guide, and you have read nothing of it. Call guide_read_section first.",
      "Refused (PLAN-READ): scenario a cites shop, and you have read nothing of it. Call shop_goto first.",
      'Refused (PLAN-DATA): no result of orders-db showed "Veldane" in this session. Read it first with orders_db_search, or correct the value. A value the test invents has from "made-up".',
      'Refused (PLAN-DATA): no result of shop showed "Lena Brook" in this session. Read it first with shop_goto, or correct the value. A value the test invents has from "made-up".',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "No order matches zzqx", which no screen of shop showed in this session. Do step 1, "Search for zzqx", with shop_fill, then copy a text that appeared after it, as the screen gives it.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "zzqx", a value of its data that no field of shop held in this session. Type it with shop_fill and do the step, then expect what the screen answered: the field only echoes the value.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "Orders", which no screen of shop showed in this session. Do step 1, "Search for zzqx", with shop_fill, then copy a text that appeared after it, as the screen gives it.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "ORD-1057", which no screen of shop showed in this session. Do step 1, "Search for zzqx", with shop_fill, then copy a text that went after it, as the screen gives it.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "Lena", which no screen of shop showed in this session. Do step 1, "Search for zzqx", with shop_fill, then copy a text that went after it, as the screen gives it.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "Gone", which no screen of shop showed in this session. Do step 1, "Search for zzqx", with shop_fill, then copy a text that went after it, as the screen gives it.',
      "Refused (PLAN-READ): scenario b cites shop, and you have read nothing of it. Call shop_goto first.",
      'Refused (PLAN-SHOWN): scenario b, expect 1.1, names "Orders", which no screen of shop showed in this session. Do step 1, "Open the orders", with shop_click, then copy a text that appeared after it, as the screen gives it.',
      "Refused (PLAN-READ): scenario c cites shop, and you have read nothing of it. Call shop_goto first.",
      'Refused (PLAN-SHOWN): scenario c, expect 1.1, names "Orders", which no screen of shop showed in this session. Do step 1, "Go to the orders page", with shop_goto, then copy a text that appeared after it, as the screen gives it.',
      // Nothing was done on the shop: one message says so, whatever the number of the steps.
      `Refused (PLAN-LOCATOR): ${UNEXPLORED("the scenarios a, b, c are")}`,
      "Nothing else was refused.",
    ]);
    await search!.execute({});
    await act(screens, "goto");
    await act(screens, "fill");
    const fixed = (shows: string[], more: { value: string; from: string }[] = []) => ({
      scenarios: [
        {
          ...submitted.scenarios[0]!,
          sources: [{ source: "orders-db" }, { source: "shop" }, { source: "specs" }],
          data: [...data.slice(0, 4), { value: "ORD-1042", from: "orders-db" }, ...more],
          // The value the field holds untyped is shown once the action that filled it is done: the step cites it.
          steps: [{ action: "Search zzqx", actions: [1, 2], expects: [{ result: "Nothing matches", shows, absent: ["ORD-1057", "Lena"] }] }],
        },
        scenario("b"),
        scenario("c"),
      ],
    });
    // A text the base gave, and no screen of the application: a test could not find it as the screen gives it.
    assert.deepEqual(await submit(made, fixed(["Mira Veldane", "zzqx", "Orders"])), {
      error: [
        'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "Mira Veldane", which no screen of shop showed in this session. Do step 1, "Search zzqx", with the browser tools, then copy a text that appeared after it, as the screen gives it.',
        "Nothing else was refused.",
        HOLDS("b", "c"),
        CORRECT,
      ].join("\n"),
    });
    // A value put together from fields its source showed apart is read only when each part was.
    assert.deepEqual(await submit(made, fixed(["orders", "zzqx", "Orders"], [{ value: "Veldane ORD-9999", from: "orders-db" }])), {
      error:
        'Refused (PLAN-DATA): no result of orders-db showed "Veldane ORD-9999" in this session. Read it first with orders_db_search, or correct the value. A value the test invents has from "made-up".\nNothing else was refused.\n' +
        [HOLDS("b", "c"), CORRECT].join("\n"),
    });
    // The values of the data of a source, spaces and case aside, whole or in parts, a part too short to check left aside; a source without any tool is held to nothing.
    assert.equal(await submit(made, fixed(["orders", "zzqx", "Orders"], [{ value: "Veldane, ORD-1042 9", from: "orders-db" }])), ACCEPTED);
  });

  it("refuse a made-up value a screen or a source showed before it was typed, a text expected gone only a field showed, and a nominal scenario that expects gone the value it typed", async () => {
    const { proposal: made, screens, reads } = await proposal();
    await reads.tools()[0]!.execute({});
    await act(screens, "fill");
    await act(screens, "fill", { value: "Lena Brook" });
    await act(screens, "click");
    const searched = (changes: Partial<Scenario>) =>
      scenario("a", {
        kind: "functional",
        level: "functional",
        effect: "read",
        steps: [{ action: "Search zzqx", expects: [{ result: "The order of Mira Veldane shows", shows: ["ORD-1042"], absent: ["zzqx"] }] }],
        ...changes,
      });
    const data = [
      { value: "Lena Brook", from: "made-up" },
      { value: "Mira Veldane", from: "made-up" },
      { value: "Long Long", from: "made-up" },
      { value: "zzqx", from: "made-up" },
    ];
    const lena = (steps: Scenario["steps"]) => scenario("b", { kind: "functional", data: [{ value: "Lena Brook", from: "shop" }], steps });
    const cancelled = { action: "Cancel the order of Lena Brook", expects: [{ result: "Its order goes", shows: [], absent: ["Lena Brook"] }] };
    const negative = scenario("c", {
      kind: "functional",
      level: "functional",
      effect: "read",
      case: "negative",
      data: [{ value: "zzqx", from: "made-up" }],
      steps: [{ action: "Search zzqx", expects: [{ result: "Another order shows", shows: ["ORD-1042"], absent: [] }] }],
    });
    assert.deepEqual(((await submit(made, { scenarios: [searched({ data }), lena([cancelled]), negative] })) as { error: string }).error.split("\n"), [
      'Refused (PLAN-MADE-UP): scenario a gives "Lena Brook" as made-up, and shop showed it before you typed it: the test does not invent it. Give its source instead: { "value": "Lena Brook", "from": "shop" }.',
      'Refused (PLAN-MADE-UP): scenario a gives "Mira Veldane" as made-up, and shop showed it before you typed it: the test does not invent it. Give its source instead: { "value": "Mira Veldane", "from": "shop" }.',
      'Refused (PLAN-MADE-UP): scenario a gives "Long Long" as made-up, and orders-db showed it before you typed it: the test does not invent it. Give its source instead: { "value": "Long Long", "from": "orders-db" }.',
      'Refused (PLAN-SHOWN): scenario a, expect 1.1, names in absent "zzqx", which the screens of shop showed only in a field: the field keeps what you typed whatever the application answers. Put in absent a text the action removed, such as a row the search filtered out.',
      'Refused (PLAN-NOMINAL): scenario b is nominal: its data is what it finds, and "Lena Brook" in absent of expect 1.1 says it finds nothing. Put it in shows, or make the scenario negative; if a step removes it, put it in shows of the step before that makes or finds it. If the screens found nothing with "Lena Brook", try a part of it, such as a first or a last name, with the browser tools.',
      "Nothing else was refused.",
      HOLDS("c"),
      CORRECT,
    ]);
    // A value a step before shows is removed, not searched in vain; an application without a user interface is held to none of its screens.
    const found = { action: "Find the order of Lena Brook", actions: [1], expects: [{ result: "Its order shows", shows: ["Lena Brook"], absent: [] }] };
    const ledger = scenario("c", {
      application: "ledger",
      data: [{ value: "Quill", from: "made-up" }],
      steps: [{ action: "Search Quill", expects: [{ result: "Quill is echoed", shows: ["Quill"], absent: ["Quill"] }] }],
    });
    const fixed = searched({
      case: "negative",
      data: [
        { value: "Mira Veldane", from: "shop" },
        { value: "Long Long", from: "orders-db" },
        { value: "zzqx", from: "made-up" },
      ],
      steps: [{ action: "Search zzqx", expects: [{ result: "Another order shows", shows: ["ORD-1042"], absent: ["ORD-1057"] }] }],
    });
    assert.equal(await submit(made, { scenarios: [fixed, lena([found, cancelled]), ledger] }), ACCEPTED);
    // A scenario that writes makes go what it changes: that it is gone is what it verifies.
    const again = await proposal();
    await again.reads.tools()[0]!.execute({});
    await act(again.screens, "fill");
    await act(again.screens, "fill", { value: "Lena Brook" });
    await act(again.screens, "click");
    assert.equal(await submit(again.proposal, { scenarios: [fixed, { ...lena([cancelled]), effect: "write" }, ledger] }), ACCEPTED);
  });

  it("refuse a step that types in a scenario without data, and a text only the name of a field or a value typed in it showed", async () => {
    const { proposal: made, screens, reads } = await proposal();
    await reads.tools()[0]!.execute({});
    await act(screens, "fill", { value: "Lena" });
    await act(screens, "click");
    const search = (action: string, shows: string[]) => [{ action, expects: [{ result: "The search answers", shows, absent: [] }] }];
    const submitted = (data: Scenario["data"], shows: string[]) => ({
      scenarios: [
        functional("a", { data, steps: search("Enter Lena in the search field", shows) }),
        // A negative scenario that types nothing, such as one that submits an empty search, needs no data.
        functional("b", { case: "negative", steps: search("Press Enter in the empty search field", ["ORD-1042"]) }),
        functional("c", { application: "ledger", case: "negative", steps: search("Search for Lena", ["ORD-1042"]) }),
      ],
    });
    assert.deepEqual(((await submit(made, submitted([], ["Search orders", "Lena", "ORD-1042"]))) as { error: string }).error.split("\n"), [
      'Refused (PLAN-INPUT): scenario a, step 1, "Enter Lena in the search field", types a value, and the scenario has no data: its test may type only values of its data. Put the value the step types in data, with from "shop" for one a screen of shop showed, or from "made-up" for one the test invents, such as { "value": "zqxw", "from": "made-up" }. A step that types nothing, such as one that leaves a field empty, says what it clicks instead.',
      'Refused (PLAN-INPUT): scenario a, expect 1.1, names "Search orders", which the screens of shop showed only as the name of a field: no text of the page holds it, and a test finds the field by it. Put in shows a text the screens showed beside the fields, such as a heading, a row or a count of results.',
      "Nothing else was refused.",
      HOLDS("b", "c"),
      CORRECT,
    ]);
    // A value of the data the agent typed and the screens showed nowhere else is an echo of the field.
    assert.deepEqual((await submit(made, submitted([{ value: "Lena", from: "shop" }], ["ORD-1042"]))) as string, ACCEPTED);
  });

  it("refuse a value typed in a field as what a scenario expects, or as a value of the data the application gave, and keep one a field held untyped", async () => {
    const { proposal: made, screens } = await proposal();
    await act(screens, "fill", { value: "Quill Zed" });
    await act(screens, "click");
    // A field the application fills, such as one of a form to edit, holds what it gave.
    await act(screens, "fill");
    const echoed = (value: string) => ({
      scenarios: [
        functional("a", {
          data: [{ value, from: "shop" }],
          steps: [{ action: `Search ${value}`, actions: [1, 3, 4], expects: [{ result: "The search answers", shows: [value, "ORD-1042"], absent: [] }] }],
        }),
        scenario("b"),
        scenario("c"),
      ],
    });
    assert.deepEqual(((await submit(made, echoed("Quill Zed"))) as { error: string }).error.split("\n"), [
      'Refused (PLAN-INPUT): scenario a, expect 1.1, names "Quill Zed", which the screens of shop showed only in a field you typed it in: the field echoes what the test types, whatever the application answers. Put in shows what the application answered beside the fields, such as a row, a message or a count of results.',
      'Refused (PLAN-DATA): no result of shop showed "Quill Zed" in this session. Read it first with shop_goto, or correct the value. A value the test invents has from "made-up".',
      "Nothing else was refused.",
      HOLDS("b", "c"),
      CORRECT,
    ]);
    assert.equal(screens.onlyInFields("shop", "zzqx"), "value");
    assert.equal(screens.onlyInFields("ledger", "zzqx"), undefined);
    assert.equal(screens.showsUntyped("ledger", "zzqx"), false);
    assert.equal(await submit(made, echoed("zzqx")), ACCEPTED);
  });

  it("tell to type a value of the data that no field held, with the last line of code that filled a field, from the third refusal", async () => {
    const filled = 'await page.getByRole("textbox", { name: "Search orders", exact: true }).fill("Lena");';
    const coded = (tool: ToolDefinition, code: string): ToolDefinition => ({
      ...tool,
      execute: async (args) => ({ ...((await tool.execute(args)) as object), code }),
    });
    const tools = shopTools().map((tool) =>
      tool.name === "shop_fill" ? coded(tool, filled) : tool.name === "shop_goto" ? coded(tool, 'await page.goto("/orders");') : tool,
    );
    const typed = new ScreenWatch(["shop"], tools);
    for (const action of ["goto", "fill", "click"]) await act(typed, action, { value: "Lena" });
    const echoed = {
      scenarios: [
        functional("a", {
          case: "negative",
          data: [{ value: "Quill Zed", from: "made-up" }],
          steps: [{ action: "Search Quill Zed", expects: [{ result: "The search answers", shows: ["Quill Zed", "ORD-1042"], absent: [] }] }],
        }),
        scenario("b"),
        scenario("c"),
      ],
    };
    const told = async (screens: ScreenWatch) => {
      const { proposal: made } = await proposal({ screens });
      const errors = [];
      for (let at = 0; at < 3; at += 1) errors.push(((await submit(made, echoed)) as { error: string }).error);
      return errors;
    };
    const [first, , third] = await told(typed);
    assert.equal(
      first,
      [
        'Refused (PLAN-SHOWN): scenario a, expect 1.1, names "Quill Zed", a value of its data that no field of shop held in this session. Type it with shop_fill and do the step, then expect what the screen answered: the field only echoes the value.',
        "Nothing else was refused.",
        HOLDS("b", "c"),
        CORRECT,
      ].join("\n"),
    );
    const remedy =
      'Type "Quill Zed" with shop_fill and do the step, then put in shows what the screen answered after it, such as a message or a count of results.';
    assert.equal(
      third,
      `Third refusal for the same reason. Do this:\n${remedy}\nThe last line of code that filled a field, with another value: ${filled}\n${HOLDS("b", "c")}\n${CORRECT}`,
    );
    // Without a line of code that filled a field, the remedy gives none.
    const silent = shopTools().map((tool) => (tool.name === "shop_fill" ? { ...tool, execute: async () => ({}) } : tool));
    const plain = new ScreenWatch(["shop"], silent);
    for (const action of ["goto", "fill", "click"]) await act(plain, action);
    assert.equal((await told(plain))[2], `Third refusal for the same reason. Do this:\n${remedy}\n${HOLDS("b", "c")}\n${CORRECT}`);
  });

  it("take out the echo of a value a step only types before another step, and keep every other text", async () => {
    const { proposal: made, screens, journal } = await proposal();
    await act(screens, "click");
    const typed = (text: string) => ({ result: "The field holds it", shows: [text], absent: [] });
    const answered = { action: "Click Search", expects: [{ result: "The order shows", shows: ["ORD-1042"], absent: [] }] };
    // The value invents a customer no field ever held: the echo is the only text no screen showed.
    const negative = functional("a", {
      case: "negative",
      data: [{ value: "Quill Zed", from: "made-up" }],
      steps: [{ action: "Enter 'Quill Zed' in the search field", expects: [typed("Quill Zed"), { ...typed("quill  zed"), absent: ["ORD-1057"] }] }, answered],
    });
    // A row showed the value beside the fields: the step expects what the application answered.
    const nominal = functional("b", {
      data: [{ value: "Lena Brook", from: "shop" }],
      steps: [
        { action: "Type Lena Brook in the search field", actions: [1], expects: [{ ...typed("Lena Brook"), shows: ["Lena Brook", "Orders"] }] },
        answered,
      ],
    });
    // A step that also sends the form, and the last step, keep what they show: the application may answer with the value.
    const sent = functional("c", {
      data: [{ value: "Quill Zed", from: "made-up" }],
      steps: [
        { action: "Enter Quill Zed and click Search", expects: [typed("Quill Zed")] },
        { action: "Search for Quill Zed", expects: [typed("Quill Zed")] },
      ],
    });
    // The gates number the expects as the agent wrote them, the one emptied of its echo included, and pass it over.
    const unseen = functional("d", {
      case: "negative",
      data: [{ value: "Quill Zed", from: "made-up" }],
      steps: [{ action: "Enter 'Quill Zed' in the search field", expects: [typed("Quill Zed"), typed("Unseen text")] }, answered],
    });
    assert.deepEqual(await submit(made, { scenarios: [unseen, sent, scenario("z")] }), {
      error: [
        "Refused (PLAN-RESULT): no text scenario c expects appeared, or went, after an action of yours on shop. Do its steps with shop_goto, shop_fill and shop_click, read what the page shows once opened and what each result says appeared and went, and expect that.",
        'Refused (PLAN-SHOWN): scenario d, expect 1.2, names "Unseen text", which no screen of shop showed in this session. Do step 1, "Enter \'Quill Zed\' in the search field", with shop_fill, then copy a text that appeared after it, as the screen gives it.',
        'Refused (PLAN-SHOWN): scenario c, expect 1.1, names "Quill Zed", a value of its data that no field of shop held in this session. Type it with shop_fill and do the step, then expect what the screen answered: the field only echoes the value.',
        'Refused (PLAN-SHOWN): scenario c, expect 2.1, names "Quill Zed", a value of its data that no field of shop held in this session. Type it with shop_fill and do the step, then expect what the screen answered: the field only echoes the value.',
        "Nothing else was refused.",
        HOLDS("z"),
        CORRECT,
      ].join("\n"),
    });
    // The agent is told what the harness took out of its plan.
    assert.equal(
      await submit(made, { scenarios: [negative, nominal, scenario("z")] }),
      [
        accepted(3),
        'The harness took "Quill Zed" out of expect 1.1 of scenario a: the field echoes what the step types.',
        'The harness took "quill  zed" out of expect 1.2 of scenario a: the field echoes what the step types.',
        "Next: answer with one sentence. Call no more tools.",
      ].join("\n"),
    );
    assert.deepEqual(
      made.accepted!.scenarios.slice(1).map((kept) => kept.steps.map((step) => step.expects.map((expect) => [expect.shows, expect.absent]))),
      [
        [[[[], ["ORD-1057"]]], [[["ORD-1042"], []]]],
        [[[["Lena Brook", "Orders"], []]], [[["ORD-1042"], []]]],
      ],
    );
    assert.deepEqual(
      journal
        .entries()
        .filter((entry) => entry.level === "info")
        .map((entry) => entry.message),
      [
        "The plan takes from the refused call what the gates refused nothing in: z.",
        'The harness took "Quill Zed" out of expect 1.1 of scenario a: the field echoes what the step types.',
        'The harness took "quill  zed" out of expect 1.2 of scenario a: the field echoes what the step types.',
        "The harness asked for no more scenarios: the agent said the brief is covered.",
        "The plan was accepted: z, a, b.",
      ],
    );
  });

  it("refuse a nominal scenario that types a value the screens searched in vain", async () => {
    let shown = '- heading "Orders"\n- row "ORD-1057 Lena Brook"';
    const tool = (action: string, execute: (args: { value?: string }) => void): ToolDefinition => ({
      name: `shop_${action}`,
      description: action,
      parameters: { type: "object" },
      execute: async (args) =>
        action === "snapshot" ? { page: shown, truncated: false } : (execute(args as { value?: string }), action === "goto" ? { code: OPENED } : {}),
    });
    const field = (value: string) => `- textbox "Search orders": ${value}`;
    const screens = new ScreenWatch(
      ["shop"],
      [
        tool("goto", () => undefined),
        tool("snapshot", () => undefined),
        tool("fill", ({ value = "" }) => (shown = `${shown}\n${field(value)}`)),
        tool("click", () => (shown = `- heading "Orders"\n${field("Lena Brook")}\n- columnheader "0 of 0"`)),
        tool("select_option", () => undefined),
        tool("check", () => undefined),
      ],
    );
    const { proposal: made } = await proposal({ screens });
    await act(screens, "goto");
    await act(screens, "fill", { value: "Lena Brook" });
    await act(screens, "click");
    const searched = (id: string, kind: Scenario["case"]) =>
      functional(id, {
        case: kind,
        data: [{ value: "Lena Brook", from: "shop" }],
        steps: [{ action: "Search for Lena Brook", expects: [{ result: "Nothing is found", shows: ["0 of 0"], absent: [] }] }],
      });
    // A scenario that types nothing has nothing to search, whatever its data.
    const opened = scenario("c", { data: [{ value: "Lena Brook", from: "shop" }] });
    // A scenario types the values its steps name: the part it searched, not the name of the row it opens.
    const part = functional("d", {
      data: [
        { value: "Brook", from: "shop" },
        { value: "Lena Brook", from: "shop" },
      ],
      steps: [
        { action: "Search for Brook", expects: [{ result: "The orders show", shows: ["0 of 0"], absent: [] }] },
        { action: "Open the order of Lena Brook", expects: [{ result: "The order shows", shows: ["Orders"], absent: [] }] },
      ],
    });
    // A step that names no value types any value a field held.
    const unnamed = functional("e", {
      data: [{ value: "Lena Brook", from: "shop" }],
      steps: [{ action: "Type the name in the search field", expects: [{ result: "Nothing is found", shows: ["0 of 0"], absent: [] }] }],
    });
    const refused = (id: string) =>
      `Refused (PLAN-NOMINAL): scenario ${id} is nominal, and the screens of shop found nothing with "Lena Brook": a nominal scenario finds what it searches. Replace "Lena Brook" in data, and in the step that types it, by a part of it, such as a first or a last name, that you searched with shop_fill and found, and expect what it found; or make the scenario negative.`;
    const remedy = (id: string) =>
      `Replace "Lena Brook" in data of scenario ${id}, and in the step that types it, by a part of it that shop_fill found, such as a first or a last name; or make scenario ${id} negative.`;
    // A scenario that writes types what it saves: a value a form took is none it searched.
    const saving = { ...searched("f", "nominal"), effect: "write" as const };
    const submitted = { scenarios: [searched("a", "nominal"), searched("b", "negative"), opened, part, unnamed, saving] };
    // What the call repeats of a scenario kept is set aside, and told with the refusal.
    const held = [
      HOLDS("b", "c", "d"),
      "Set aside (PLAN-DUPLICATE): scenario f is a duplicate of b. It does the same steps with the same values as b, and expects nothing b does not.",
      CORRECT,
    ];
    assert.deepEqual(await submit(made, submitted), { error: [refused("a"), refused("e"), "Nothing else was refused.", ...held].join("\n") });
    await submit(made, submitted);
    assert.deepEqual(await submit(made, submitted), {
      error: ["Third refusal for the same reason. Do this:", remedy("a"), remedy("e"), ...held].join("\n"),
    });
    // The scenarios refused are left out: the plan closes with those it holds.
    assert.equal(await submit(made, { scenarios: [] }), `${accepted(3)}\nNext: answer with one sentence. Call no more tools.`);
  });

  it("take a made-up value a source returned once a field held it: the test made it", async () => {
    const { proposal: made, screens, reads } = await proposal();
    await act(screens, "fill", { value: "Long Long" });
    await reads.tools()[0]!.execute({});
    const saved = scenario("a", { data: [{ value: "Long Long", from: "made-up" }] });
    assert.equal(await submit(made, { scenarios: [saved, scenario("b"), scenario("c")] }), ACCEPTED);
  });

  it("give the last texts of a source as what they would accept of a value it never showed", async () => {
    const { proposal: made, reads } = await proposal();
    await reads.tools()[0]!.execute({});
    const wrong = {
      scenarios: [scenario("a", { sources: [{ source: "orders-db" }], data: [{ value: "Veldano", from: "orders-db" }] }), scenario("b"), scenario("c")],
    };
    for (let at = 0; at < 2; at += 1) await submit(made, wrong);
    assert.equal(
      ((await submit(made, wrong)) as { error: string }).error,
      `Third refusal for the same reason. Do this:\nRead "Veldano" with orders_db_search, or take a value orders-db showed you last:\n- ORD-1042\n- Mira Veldane\n- 7\n- ${"Long ".repeat(40)}…\n${HOLDS("b", "c")}\n${CORRECT}`,
    );
  });
});

describe("the application of a scenario, where the APIs are tested in passes of their own", () => {
  const ledger = { scenarios: [scenario("a", { application: "ledger", sources: [{ source: "specs" }] }), scenario("b")] };

  it("is refused when it has no screen: its tests are those of its API", async () => {
    const { proposal: apart } = await proposal({ apisApart: true });
    const told = (await submit(apart, ledger)) as { error: string };
    assert.match(
      told.error,
      /Refused \(PLAN-SCREENLESS\): scenario a is of ledger, which has no screen in this environment: this plan is of the tests of the screens, and the tests of the API of ledger are planned in a pass of their own\. Leave the scenario out; a journey that calls ledger on its way is of the application whose screens it starts on\./,
    );
    assert.doesNotMatch(told.error, /PLAN-SCREENLESS\): scenario b/);
  });

  it("is held to nothing of the kind where a plan of the screens tests the applications without one too", async () => {
    const { proposal: together } = await proposal();
    const told = await submit(together, ledger);
    assert.doesNotMatch(typeof told === "string" ? told : told.error, /PLAN-SCREENLESS/);
  });
});

describe("the actions a plan cites", () => {
  const FILLED = (value: string) => `await page.getByRole("textbox", { name: "Search orders", exact: true }).fill(${JSON.stringify(value)});`;
  const shown = (text: string) => ({ result: "The orders show", shows: [text], absent: [] });
  /** The screens of the shop and of a desk, another application with a user interface. */
  const twoApplications = () =>
    new ScreenWatch(["shop", "desk"], [...shopTools(), ...shopTools().map((tool) => ({ ...tool, name: tool.name.replace("shop_", "desk_") }))]);

  it("are told to the agent by the tool: the numbers the browser tools returned, in order", () => {
    const { parameters, description } = new PlanProposal(
      { ...RULES, screens: new ScreenWatch([], []), reads: new SourceWatch([], [], []) },
      new Journal(),
    ).tool();
    const step = (
      parameters as { properties: { scenarios: { items: { properties: { steps: { items: { required: string[]; properties: Record<string, unknown> } } } } } } }
    ).properties.scenarios.items.properties.steps.items;
    assert.deepEqual(step.required, ["action", "actions", "expects"]);
    assert.deepEqual(step.properties["actions"], {
      type: "array",
      maxItems: 12,
      items: { type: "integer", minimum: 1 },
      description:
        'The numbers of the actions that did this step when you explored, in the order a test does them, as the results of the browser tools gave them in "action", such as [3, 4] for a step done by the actions 3 and 4. The first action of a scenario on a screen opens an address; scenarios may cite the same actions, such as those that sign in. A step that prepares the data of the test, or puts them back, cites the calls of the tool that calls the API instead. Empty for an application without screens.',
    });
    // A test account is read by its reference, never cited among the values the test enters.
    const data = (
      parameters as { properties: { scenarios: { items: { properties: { data: { items: { properties: { value: { description: string } } } } } } } } }
    ).properties.scenarios.items.properties.data.items.properties.value;
    assert.match(data.description, /never the name of a test account nor its credentials/);
    // The bounds of the schema are told, so that a plan is not refused for one the agent did not read.
    assert.match(description, /every value the test enters, 12 at most,/);
    assert.match(description, /then its steps as a user does them, 8 at most: cut a longer journey in several scenarios\./);
    assert.match(
      description,
      /A step has one action, in actions the numbers of the browser actions that did it when you explored, 12 at most, and 0 to 4 expects;/,
    );
    assert.match(
      description,
      /the harness writes their code and their locators from the actions you cite and the screens you saw; you never write a locator\./,
    );
  });

  it("are refused when a step cites none, one no tool returned, or one done on another application, with the last actions as what they would accept", async () => {
    const screens = twoApplications();
    const { proposal: made } = await proposal({ screens, applications: ["shop", "desk"] }, false);
    const act = (name: string, args: object = {}) =>
      screens
        .tools()
        .find((tool) => tool.name === name)!
        .execute(args);
    const submitted = {
      scenarios: [
        scenario("a", { steps: [{ action: "Open the orders", actions: [], expects: [shown("Orders")] }] }),
        scenario("b", { steps: [{ action: "Open the orders", actions: [1, 7], expects: [shown("Orders")] }] }),
        scenario("c", { steps: [{ action: "Open the orders", actions: [2], expects: [shown("Orders")] }] }),
      ],
    };
    // Before any action on the shop, one message says so, in place of one for each step.
    await act("desk_goto");
    await act("shop_snapshot");
    assert.deepEqual(await submit(made, submitted), { error: `Refused (PLAN-LOCATOR): ${UNEXPLORED("the scenarios a, b, c are")}\nNothing else was refused.` });
    const one = { ...submitted, scenarios: [submitted.scenarios[0]!, scenario("b", { application: "ledger" }), scenario("c", { application: "ledger" })] };
    assert.deepEqual(await submit(made, one), {
      error: `Refused (PLAN-LOCATOR): ${UNEXPLORED("scenario a is")}\nNothing else was refused.\n${HOLDS("b", "c")}\n${CORRECT}`,
    });
    const { proposal: again } = await proposal({ screens, applications: ["shop", "desk"] }, false);
    assert.deepEqual(await act("shop_goto"), {
      url: "/orders",
      code: OPENED,
      action: 2,
      page: '- heading "Orders"\n- row "ORD-1057 Lena Brook"',
      truncated: false,
    });
    const refused = (await submit(again, { scenarios: [submitted.scenarios[0]!, submitted.scenarios[1]!, scenario("c")] })) as { error: string };
    assert.deepEqual(refused.error.split("\n"), [
      'Refused (PLAN-LOCATOR): scenario a, step 1, "Open the orders", cites no action: the harness writes the code of a step from the actions that did it. Do the step with the browser tools of shop, such as shop_click, then give in actions the numbers their results return in "action", such as "actions": [3, 4] for a step done by the actions 3 and 4.',
      'Refused (PLAN-LOCATOR): scenario b, step 1, "Open the orders", cites the action 1, done on desk: a test of the level functional acts on shop alone. If the scenario verifies in one application what it did in the other, give it the level cross-application, which a test of two applications has; otherwise do the step with the browser tools of shop, such as shop_click, and cite the numbers their results return in "action".',
      'Refused (PLAN-LOCATOR): scenario b, step 1, "Open the orders", cites the action 7, which no browser tool returned in this session. Give in actions the numbers the results of the browser tools of shop return in "action"; do the step again if you no longer have them.',
      'Refused (PLAN-LOCATOR): scenario c, step 1, "Open the orders", cites the action 1, done on desk: a test of the level functional acts on shop alone. If the scenario verifies in one application what it did in the other, give it the level cross-application, which a test of two applications has; otherwise do the step with the browser tools of shop, such as shop_click, and cite the numbers their results return in "action".',
      "Nothing else was refused.",
    ]);
    await submit(again, submitted);
    assert.equal(
      ((await submit(again, submitted)) as { error: string }).error,
      `Third refusal for the same reason. Do this:\nGive in actions of each step the numbers of the actions that did it. The last actions on shop, each after its number:\n2: ${OPENED}\n${HOLDS("c")}\n${CORRECT}`,
    );
    const fixed = {
      scenarios: ["a", "b", "c"].map((id) => scenario(id, { steps: [{ action: "Open the orders", actions: [2], expects: [shown("Orders")] }] })),
    };
    assert.equal(await submit(again, fixed), ACCEPTED);
  });

  it("are refused when they act on an application after the agent signed in to it and cite none of the actions that did, which they name", async () => {
    const { proposal: made, screens } = await proposal({}, true);
    const password = { value: { account: "demo", field: "password" } };
    // 1 opens the orders, 2 clicks, 3 and 4 type the credentials, 5 sends them; 6 opens the orders again, 7 types, 8 sends, 9 clicks.
    for (const [action, args] of [["click"], ["fill", password], ["fill", password], ["click"], ["goto"], ["fill", password], ["click"], ["click"]] as const)
      await act(screens, action, args);
    const steps = (a: number[], b: number[]) => ({
      scenarios: [
        scenario("a", { steps: [{ action: "Open the orders", actions: a, expects: [shown("Orders")] }] }),
        scenario("b", { steps: [{ action: "Open the orders", actions: b, expects: [shown("Orders")] }] }),
        scenario("c", { steps: [{ action: "Open the orders", actions: [1], expects: [shown("Orders")] }] }),
      ],
    });
    const refused = ((await submit(made, steps([1, 5], [6, 9]))) as { error: string }).error.split("\n");
    assert.deepEqual(
      refused.filter((line) => line.includes("PLAN-SIGNIN")),
      [
        'Refused (PLAN-SIGNIN): scenario a acts on shop after the actions 3, 4 signed in to it, and none of its steps cites them: a test starts signed out. Cite them first in the actions of the first step that acts on shop, such as "actions": [3, 4, …]; or, for a scenario that verifies what a person who is not signed in sees, do its steps again signed out and cite those actions.',
        'Refused (PLAN-SIGNIN): scenario b acts on shop after the actions 6, 7, 8 signed in to it, and none of its steps cites them: a test starts signed out. Cite them first in the actions of the first step that acts on shop, such as "actions": [6, 7, 8, …]; or, for a scenario that verifies what a person who is not signed in sees, do its steps again signed out and cite those actions.',
      ],
    );
    // A scenario whose actions all came before any sign-in, as c, is held to nothing; one that cites the sign-in is accepted.
    assert.equal(await submit(made, steps([1], [6, 7, 8, 9])), ACCEPTED);
  });

  it("are refused when they cite an action that signs in more than once: a test signs in once, then stays signed in", async () => {
    const { proposal: made, screens } = await proposal({}, true);
    const password = { value: { account: "demo", field: "password" } };
    // 1 opens the orders, 2 types the password, 3 sends it, 4 clicks.
    for (const [action, args] of [["fill", password], ["click"], ["click"]] as const) await act(screens, action, args);
    const plan = (second: number[]) => ({
      scenarios: [
        scenario("a", {
          steps: [
            { action: "Sign in", actions: [1, 2, 3], expects: [shown("Orders")] },
            { action: "Search the orders", actions: second, expects: [shown("Orders")] },
          ],
        }),
      ],
    });
    for (const [second, number] of [
      [[3, 4], 3],
      [[2, 3, 4], 2],
    ] as const) {
      const refused = (await submit(made, plan([...second]))) as { error: string };
      assert.ok(
        refused.error.includes(
          `Refused (PLAN-SIGNIN): scenario a cites the action ${number} (${screens.action(number)!.code}), which signs in to shop, more than once: its test signs in once, then stays signed in`,
        ),
        refused.error,
      );
    }
    // The address the scenario opens may be cited again, as a step that restores does.
    assert.equal(typeof (await submit(made, plan([1, 4]))), "string");
  });

  it("hold to nothing a scenario that acts after credentials typed then left, an address opened in place of sending them", async () => {
    const { proposal: made, screens } = await proposal({}, true);
    const password = { value: { account: "demo", field: "password" } };
    // 1 opens the orders, 2 and 3 type the credentials, 4 opens another address without sending them, 5 clicks there.
    for (const [action, args] of [["fill", password], ["fill", password], ["goto"], ["click"]] as const) await act(screens, action, args);
    const plan = { scenarios: [scenario("a", { steps: [{ action: "Open the orders", actions: [4, 5], expects: [shown("Orders")] }] })] };
    const told = await submit(made, plan);
    assert.equal(typeof told, "string", JSON.stringify(told));
  });

  it("hold to nothing a scenario that acts after a sign-out ended the sign-in, and to one again after a new sign-in", async () => {
    const { proposal: made, screens } = await proposal({}, true);
    const password = { value: { account: "demo", field: "password" } };
    const logout = { target: { role: "link", name: "Logout" } };
    // 1 opens the orders; 2 types the password, 3 sends it; 4 signs out; 5 opens an address, 6 clicks; 7 types, 8 sends, 9 clicks.
    for (const [action, args] of [["fill", password], ["click"], ["click", logout], ["goto"], ["click"], ["fill", password], ["click"], ["click"]] as const)
      await act(screens, action, args);
    const plan = (actions: number[]) => ({ scenarios: [scenario("a", { steps: [{ action: "Open the orders", actions, expects: [shown("Orders")] }] })] });
    const refused = (await submit(made, plan([5, 9]))) as { error: string };
    assert.match(refused.error, /^Refused \(PLAN-SIGNIN\): scenario a acts on shop after the actions 7, 8 signed in to it/);
    assert.equal(typeof (await submit(made, plan([5, 6]))), "string");
  });

  it("start, for each scenario, with one that opens an address: its test starts on an empty page", async () => {
    const { proposal: made, screens } = await proposal({}, false);
    await act(screens, "click");
    const clicked = {
      scenarios: ["a", "b", "c"].map((id) => scenario(id, { steps: [{ action: "Open the orders", actions: [1], expects: [shown("Orders")] }] })),
    };
    const start = (id: string, example: string) =>
      `Refused (PLAN-START): scenario ${id} starts with the action 1 (${CLICKED}), which opens no address, and its test starts on an empty page. Open the first address of the scenario with shop_goto, do its steps from there, and cite that action first in step 1${example}.`;
    assert.deepEqual(await submit(made, clicked), { error: [start("a", ""), start("b", ""), start("c", ""), "Nothing else was refused."].join("\n") });
    await act(screens, "goto");
    const example = `, such as the action 2 (${OPENED})`;
    assert.deepEqual(await submit(made, clicked), {
      error: [start("a", example), start("b", example), start("c", example), "Nothing else was refused."].join("\n"),
    });
    assert.equal(
      ((await submit(made, clicked)) as { error: string }).error,
      [
        "Third refusal for the same reason. Do this:",
        ...["a", "b", "c"].map((id) => `Cite first, in actions of step 1 of scenario ${id}, an action of shop_goto${example}, then the actions done after it.`),
      ].join("\n"),
    );
    const opened = {
      scenarios: ["a", "b", "c"].map((id) => scenario(id, { steps: [{ action: "Open the orders", actions: [2, 1], expects: [shown("Orders")] }] })),
    };
    assert.equal(await submit(made, opened), ACCEPTED);
    assert.deepEqual(made.accepted!.scenarios[0]!.steps[0]!.code, [OPENED, CLICKED]);
    // The example is the address opened last before the first action, not one opened after it.
    const { proposal: later, screens: seen } = await proposal();
    await act(seen, "click");
    await act(seen, "goto");
    const fromClick = {
      scenarios: ["a", "b", "c"].map((id) => scenario(id, { steps: [{ action: "Open the orders", actions: [2], expects: [shown("Orders")] }] })),
    };
    assert.match(((await submit(later, fromClick)) as { error: string }).error, /starts with the action 2 [^\n]*, such as the action 1 \(/);
  });

  it("typed only values of the data of their scenario, a part of one, nothing, or the credential of an account", async () => {
    const { proposal: made, screens } = await proposal();
    await act(screens, "fill", { value: "Quill Zed" });
    await act(screens, "fill", { value: "Lena" });
    await act(screens, "fill", { value: "" });
    await act(screens, "fill", { value: { account: "demo", field: "username" } });
    await act(screens, "select_option", { option: "Paid" });
    await act(screens, "check", { checked: true });
    const typing = (id: string, data: Scenario["data"]) =>
      scenario(id, { data, steps: [{ action: "Open the orders, then look for an order", actions: [1, 2, 3, 4, 5, 6, 7], expects: [shown("Orders")] }] });
    const refused = (id: string, typed: string) =>
      `Refused (PLAN-INPUT): scenario ${id}, step 1, "Open the orders, then look for an order", cites the action ${typed === '"Quill Zed"' ? 2 : 6}, which typed ${typed}, and ${typed} is no value of the data of the scenario: its test may type only values of its data. Put it in data, with from "shop" for a value a screen of shop showed before you typed it, or from "made-up" for one the test invents, such as { "value": ${typed}, "from": "made-up" }; or do the step again with a value of the data, and cite that action.`;
    const data = [
      { value: "Quill Zed", from: "made-up" },
      { value: "Lena Brook", from: "shop" },
    ];
    assert.deepEqual(await submit(made, { scenarios: [typing("a", data), typing("b", [...data, { value: "Paid", from: "made-up" }]), scenario("c")] }), {
      error: [refused("a", '"Paid"'), "Nothing else was refused.", HOLDS("b", "c"), CORRECT].join("\n"),
    });
    assert.deepEqual(await submit(made, { scenarios: [typing("a", [{ value: "Lena Brook", from: "shop" }]), scenario("b"), scenario("c")] }), {
      error: [refused("a", '"Quill Zed"'), refused("a", '"Paid"'), "Nothing else was refused.", HOLDS("b", "c"), CORRECT].join("\n"),
    });
  });

  it("are written to the plan, whose code may hold the value of no declared variable", async () => {
    const { proposal: made, screens } = await proposal({ secrets: [{ variable: "SHOP_PASSWORD", value: "s3cret-pass" }] });
    await act(screens, "fill", { value: "s3cret-pass" });
    const typed = scenario("a", { data: [], steps: [{ action: "Sign in", actions: [1, 2], expects: [shown("Orders")] }] });
    const refused = (await submit(made, { scenarios: [typed, scenario("b"), scenario("c")] })) as { error: string };
    assert.equal(
      refused.error.split("\n")[0],
      "Refused (PLAN-SECRET): the plan holds the value of SHOP_PASSWORD. Leave it out; a test reads it with process.env.SHOP_PASSWORD.",
    );
    // The credential of an account is typed by its reference, never as a text.
    assert.equal(
      refused.error.split("\n")[1],
      'Refused (PLAN-INPUT): scenario a, step 1, "Sign in", cites the action 2, which typed the value of SHOP_PASSWORD as a text: a test never holds it. Do the step again with shop_fill and the reference of the account in place of the text, such as "value": { "account": "<its name>", "field": "password" }, as the description of shop_fill gives it, then cite that action.',
    );
    assert.ok(!refused.error.includes("s3cret-pass"));
  });

  it("give each step its lines of code, in the order cited, and each expected text the element a screen showed it in, when one did", async () => {
    const { proposal: made, screens, reads } = await proposal();
    await reads.tools()[0]!.execute({});
    await act(screens, "fill", { value: "Veldane" });
    await act(screens, "click");
    const searched = scenario("a", {
      kind: "functional",
      level: "functional",
      effect: "read",
      data: [{ value: "Veldane", from: "orders-db" }],
      sources: [{ source: "orders-db" }],
      steps: [
        { action: "Open the orders", actions: [1], expects: [] },
        {
          action: "Search the orders of Veldane, then send",
          actions: [2, 3],
          expects: [{ result: "The order of Mira Veldane shows, the other goes", shows: ["ORD-1042", "Veldane"], absent: ["ORD-1057"] }],
        },
      ],
    });
    // An application without a user interface has no action: those cited are left out, and no element is given.
    const ledger = scenario("b", { application: "ledger", steps: [{ action: "Get the orders", actions: [1, 3], expects: [shown("ORD-1042")] }] });
    assert.equal(await submit(made, { scenarios: [searched, ledger, scenario("c")] }), ACCEPTED);
    const [first, second] = made.accepted!.scenarios;
    assert.deepEqual(first!.steps, [
      { action: "Open the orders", code: [OPENED], lines: [onOrders(OPENED)], expects: [] },
      {
        action: "Search the orders of Veldane, then send",
        code: [FILLED("Veldane"), CLICKED],
        lines: [{ ...onOrders(FILLED("Veldane")), typed: "Veldane" }, onOrders(CLICKED)],
        expects: [
          {
            result: "The order of Mira Veldane shows, the other goes",
            shows: ["ORD-1042", "Veldane"],
            absent: ["ORD-1057"],
            // The rows end with no locator and are named by more than the text: their texts are found by themselves. The field that held the
            // value typed is no longer on the screen the step ends on: an element comes from that screen alone.
            elements: [],
          },
        ],
      },
    ]);
    assert.deepEqual(second!.steps, [{ action: "Get the orders", code: [], lines: [], expects: [{ ...shown("ORD-1042"), elements: [] }] }]);
    assert.ok(!("actions" in first!.steps[0]!));
  });
});

describe("the element of each expected text, as the harness checked its locator on the page", () => {
  const PAGE = [
    '- heading "Orders"',
    '- table "Open orders":',
    '  - row "ORD-1 Active":',
    '    - cell "Active"',
    '  - row "ORD-2 Active":',
    '    - cell "Active"',
    '- cell "Paid"',
    '- cell "Ghost"',
  ].join("\n");
  /** A page with two cells "Active", one alone in the row of ORD-1, three cells "Paid" nothing tells apart, and no cell "Ghost" a test finds. */
  const matches: TargetMatcher = async (_application, targets) =>
    named(targets).map(({ role, name, within }) => {
      const count = name === "Ghost" ? 0 : name === "Paid" ? 3 : name === "Active" && within === undefined ? 2 : 1;
      const scope = within === undefined ? "page" : `page.getByRole("${within.role}", { name: "${within.name}" })`;
      return { code: `${scope}.getByRole("${role}", { name: "${name}", exact: true })`, count, visible: count === 1 };
    });
  const tool = (action: string, result: unknown): ToolDefinition => ({
    name: `shop_${action}`,
    description: action,
    parameters: { type: "object" },
    execute: async () => result,
  });
  /** A proposal whose agent opened that page. */
  const opened = async () => {
    const actions = ["click", "fill", "select_option", "check"].map((action) => tool(action, {}));
    const screens = new ScreenWatch(
      ["shop"],
      [tool("goto", { url: "/orders", code: OPENED }), tool("snapshot", { page: PAGE, truncated: false }), ...actions],
      matches,
    );
    const made = await proposal({ screens }, false);
    await act(screens, "goto");
    return made;
  };
  const expecting = (id: string, shows: string[], absent: string[] = []) =>
    scenario(id, { steps: [{ action: "Open the orders", expects: [{ result: "The orders show", shows, absent }] }] });
  const ACTIVE = 'page.getByRole("cell", { name: "Active", exact: true })';
  const IN_ROW = 'page.getByRole("row", { name: "ORD-1 Active" }).getByRole("cell", { name: "Active", exact: true })';
  const PAID = 'page.getByRole("cell", { name: "Paid", exact: true })';
  const submitted = { scenarios: [expecting("a", ["Active", "Orders"]), expecting("b", ["Active"], ["Paid"]), expecting("c", ["Orders"])] };
  const ASKED = [
    "The plan is not accepted yet. The harness looked on the page for the element of each expected text, and asks you about 2 of them, once:",
    `Proposal 1: "Active" (scenario a, expect 1.1) is shown by 2 elements of shop. The harness proposes to assert it on one of them alone: ${IN_ROW}. Check that it is the element you mean: if it is, put 1 in accepts. Otherwise expect a more precise text, such as the text of the whole row.`,
    'Warning 2: "Paid" (scenario b, expect 1.1) is shown by 3 elements of shop, and the harness found no locator of one of them alone. If any of them will do, put 2 in accepts: the test will then assert that one of them at least shows it, or that none is left. Otherwise expect a more precise text, such as the text of the whole row.',
    "Next: call propose_plan again with the plan, what you correct in it, and accepts. What you leave unanswered is asserted on any of its elements, and is not asked again.",
  ].join("\n");
  const elementsOf = (made: PlanProposal) => made.accepted!.scenarios.map((kept) => kept.steps[0]!.expects[0]!.elements);
  const notes = (journal: Journal) => journal.entries().map((entry) => entry.message);

  it("refuses a text whose element designated nothing the page showed", async () => {
    const { proposal: made } = await opened();
    assert.deepEqual(await submit(made, { scenarios: [expecting("a", ["Ghost"]), expecting("b", ["Orders"]), expecting("c", ["Orders"])] }), {
      error: [
        'Refused (PLAN-ELEMENT): scenario a, expect 1.1, names "Ghost", and its element, page.getByRole("cell", { name: "Ghost", exact: true }), designated nothing the page showed when the harness looked for it: a test would not find it. Take shop_snapshot of the screen that shows the text, then expect a text as a line of that snapshot gives it, such as the name of a heading or of a row, or the text of a message.',
        "Nothing else was refused.",
        HOLDS("b", "c"),
        CORRECT,
      ].join("\n"),
    });
  });

  it("asks once about each element several share the locator of, proposes the locator of one alone when it found one, and writes what the agent accepts", async () => {
    const { proposal: made, journal } = await opened();
    assert.equal(await submit(made, submitted), ASKED);
    assert.equal(made.accepted, undefined);
    assert.deepEqual(notes(journal), [
      `The harness proposed to the agent (1) to assert "Active" on ${IN_ROW}: 2 elements share ${ACTIVE}.`,
      `The harness warned the agent (2) that 3 elements share ${PAID}, which shows "Paid".`,
    ]);
    assert.equal(await submit(made, { ...submitted, accepts: [1, 2] }), ACCEPTED);
    const heading = { text: "Orders", locator: 'page.getByRole("heading", { name: "Orders", exact: true })', field: false };
    assert.deepEqual(elementsOf(made), [
      [{ text: "Active", locator: IN_ROW, field: false }, heading],
      [
        { text: "Active", locator: IN_ROW, field: false },
        { text: "Paid", locator: PAID, field: false, count: 3 },
      ],
      [heading],
    ]);
    assert.deepEqual(notes(journal).slice(2, 4), [
      `The agent accepted proposal 1: "Active" is asserted on ${IN_ROW}.`,
      `The agent accepted warning 2: "Paid" is asserted on any of the 3 elements ${PAID}.`,
    ]);
  });

  it("asks nothing twice: what the agent leaves unanswered is asserted on any of the elements, by their number", async () => {
    const { proposal: made, journal } = await opened();
    assert.equal(await submit(made, submitted), ASKED);
    assert.equal(await submit(made, submitted), ACCEPTED);
    assert.deepEqual(elementsOf(made).slice(0, 2), [
      [
        { text: "Active", locator: ACTIVE, field: false, count: 2 },
        { text: "Orders", locator: 'page.getByRole("heading", { name: "Orders", exact: true })', field: false },
      ],
      [
        { text: "Active", locator: ACTIVE, field: false, count: 2 },
        { text: "Paid", locator: PAID, field: false, count: 3 },
      ],
    ]);
    assert.deepEqual(notes(journal).slice(2, 4), [
      `The agent left proposal 1 unanswered: "Active" is asserted on any of the 2 elements ${ACTIVE}.`,
      `The agent left warning 2 unanswered: "Paid" is asserted on any of the 3 elements ${PAID}.`,
    ]);
  });

  it("keeps the plan open, once, when a call with no scenario answers its questions: the scenarios asked about are not kept yet", async () => {
    const { proposal: made, journal } = await opened();
    assert.match((await add(made, submitted)) as string, /^The plan is not accepted yet\./);
    const ids = submitted.scenarios.map((planned) => planned.id).join(", ");
    assert.equal(
      await add(made, { scenarios: [] }),
      [
        `The plan is not closed yet. The scenarios of your last call, ${ids}, are not kept yet: the harness asked you about them, and a call with no scenario answers nothing.`,
        'Next: call propose_plan again with those scenarios, corrected or as they were: that keeps them. To leave them out instead, call propose_plan with "scenarios": [] again: that closes the plan without them.',
      ].join("\n"),
    );
    assert.ok(
      notes(journal).includes(
        `The agent submitted no scenario while ${ids} awaited its answer to a question of the harness; it was told once that they are not kept yet.`,
      ),
    );
    assert.equal(await submit(made, submitted), ACCEPTED);
  });

  it("keeps no scenario of a refused call before it asked about its elements, and says which to send again", async () => {
    const { proposal: made } = await opened();
    const ghost = expecting("a", ["Ghost"]);
    const one = (await add(made, { scenarios: [ghost, expecting("b", ["Active"]), expecting("c", ["Orders"])] })) as { error: string };
    assert.deepEqual(one.error.split("\n").slice(1), [
      "Nothing else was refused.",
      HOLDS("c"),
      "Not kept yet: b. The harness has a question about it, which it asks once nothing is refused: send it again.",
      `Next: correct what is refused, and call propose_plan with only the scenarios corrected or added, and the one not kept yet: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.`,
    ]);
    const fixed = { scenarios: [expecting("a", ["Orders"]), expecting("b", ["Active"])] };
    assert.match((await add(made, fixed)) as string, /asks you about 1 of them, once:\nProposal 1: "Active"/);
    assert.equal(await submit(made, { ...fixed, accepts: [1] }), ACCEPTED);
    assert.deepEqual(
      made.accepted!.scenarios.map((kept) => kept.id),
      ["c", "a", "b"],
    );
    // A call none of whose scenarios is kept says so of each, and of no plan.
    const { proposal: none } = await opened();
    const all = (await add(none, { scenarios: [ghost, expecting("b", ["Active"]), expecting("d", ["Orders"], ["Paid"])] })) as { error: string };
    assert.deepEqual(all.error.split("\n").slice(1), [
      "Nothing else was refused.",
      "Not kept yet: b, d. The harness has a question about them, which it asks once nothing is refused: send them again.",
      `Next: correct what is refused, and call propose_plan with only the scenarios corrected or added, and those not kept yet: those the plan holds are not sent again, and one that bears the id of one of them replaces it. Leave out a scenario that cannot be corrected, and say why in uncovered.`,
    ]);
    assert.equal(none.drafted, false);
  });

  it("keeps a scenario of a refused call it asked about already, with what the call accepts", async () => {
    const { proposal: made } = await opened();
    const active = expecting("b", ["Active"]);
    assert.match((await add(made, { scenarios: [active] })) as string, /^The plan is not accepted yet\./);
    const refused = (await add(made, { scenarios: [expecting("a", ["Ghost"]), active], accepts: [1] })) as { error: string };
    assert.deepEqual(refused.error.split("\n").slice(2), [HOLDS("b"), CORRECT]);
    assert.match((await add(made, { scenarios: [] })) as string, /^The plan was accepted with 1 scenario: /);
    assert.deepEqual(elementsOf(made), [[{ text: "Active", locator: IN_ROW, field: false }]]);
  });

  it("asks about an element the plan comes to name later, and only about it", async () => {
    const { proposal: made } = await opened();
    const first = { scenarios: [expecting("a", ["Active"]), expecting("b", ["Orders"]), expecting("c", ["Orders"])] };
    assert.match((await submit(made, first)) as string, /asks you about 1 of them, once:\nProposal 1: "Active"/);
    const later = (await submit(made, submitted)) as string;
    assert.match(later, /asks you about 1 of them, once:\nWarning 2: "Paid"/);
    assert.equal(await submit(made, { ...submitted, accepts: [2] }), ACCEPTED);
  });
});

describe("a step and what it expects, held to one screen", () => {
  const search = (actions: number[]) =>
    scenario("a", {
      kind: "functional",
      level: "functional",
      effect: "read",
      data: [{ value: "zzqx", from: "made-up" }],
      steps: [
        { action: "Open the orders", actions: [1], expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] },
        { action: "Search the orders of Veldane", actions, expects: [{ result: "Her order shows", shows: ["ORD-1042"], absent: [] }] },
      ],
    });

  it("refuses a text the screen showed after another action than those its step cites, and names that action", async () => {
    const { proposal: made, screens } = await proposal();
    await act(screens, "fill", { value: "zzqx" });
    await act(screens, "click");
    const refused = (await add(made, { scenarios: [search([2])] })) as { error: string };
    assert.equal(
      refused.error.split("\n")[0],
      'Refused (PLAN-SHOWN): scenario a, expect 2.1, names "ORD-1042", which the screen did not show after the last action step 2 cites (2): it showed it after the action 3. A test asserts what a step expects once its last action is done, and would not find it. End the step on the action that leads to the screen that shows "ORD-1042" — make another step of what comes after —, or expect what the screen showed after the action 2.',
    );
    assert.match((await submit(made, { scenarios: [search([2, 3])] })) as string, /^The plan was accepted with 1 scenario/);
  });

  it("tells it with what the gates refuse in the other scenarios, and after what they refuse in its own", async () => {
    const { proposal: made, screens } = await proposal();
    await act(screens, "fill", { value: "zzqx" });
    await act(screens, "click");
    const elsewhere = { ...search([2]), id: "c", level: "business" as const };
    const refused = (await add(made, { scenarios: [search([2]), scenario("b", { level: "business" }), elsewhere] })) as { error: string };
    assert.deepEqual(
      [...refused.error.matchAll(/^Refused \((PLAN-[A-Z]+)\): scenario (\w)/gm)].map((match) => `${match[1]} ${match[2]}`),
      ["PLAN-LEVEL b", "PLAN-LEVEL c", "PLAN-SHOWN a"],
    );
  });
});

describe("what a call gives out of its place", () => {
  it("is put where it goes: the name of a level given as a kind is read as functional, and what a scenario says uncovered is the plan's", async () => {
    const { proposal: made } = await proposal({ levels: ["smoke"] });
    const kinds = (made.tool().parameters as { properties: { scenarios: { items: { properties: { kind: { enum: string[] } } } } } }).properties.scenarios.items
      .properties.kind.enum;
    assert.deepEqual(kinds, ["functional", "visual", "accessibility", "other", "smoke", "business", "cross-application", "end-to-end"]);
    const asked = { asked: "Export the orders", reason: "No screen offers it." };
    const other = { asked: "Print an order", reason: "No screen offers it." };
    const smoke = { ...scenario("a", { level: "smoke" }), kind: "smoke", uncovered: [asked] };
    await made.tool().execute(cited({ scenarios: [smoke as unknown as Scenario, scenario("b", { level: "smoke", kind: "visual" })], uncovered: [other] }));
    await add(made, { scenarios: [] });
    assert.deepEqual(
      made.accepted?.scenarios.map((kept) => [kept.kind, "uncovered" in kept]),
      [
        ["functional", false],
        ["visual", false],
      ],
    );
    assert.deepEqual(made.accepted?.uncovered, [other, asked]);
  });

  it("is the whole of what the plan leaves uncovered, when the plan says nothing of it beside its scenarios", async () => {
    const { proposal: made } = await proposal();
    const asked = { asked: "Export the orders", reason: "No screen offers it." };
    await made.tool().execute(cited({ scenarios: [{ ...scenario("a"), uncovered: [asked] } as unknown as Scenario] }));
    await add(made, { scenarios: [] });
    assert.deepEqual(made.accepted?.uncovered, [asked]);
  });
});

describe("a plan that verifies only what works", () => {
  const nominal = () => scenario("a", { kind: "functional" });

  it("is asked once what the application answers otherwise, and closed when the agent says again that the brief is covered", async () => {
    const { proposal: made, journal } = await proposal();
    await add(made, { scenarios: [nominal()] });
    const warned = await add(made, { scenarios: [] });
    assert.match(
      warned as string,
      /^The plan is not closed yet\. It holds a \(functional\)\.\nIt verifies only what works\. [^]*call propose_plan with "scenarios": \[\] again: that confirms it, and closes the plan\.$/,
    );
    assert.equal(await add(made, { scenarios: [] }), `${accepted(1)}\nNext: answer with one sentence. Call no more tools.`);
    assert.equal(
      journal
        .entries()
        .filter((entry) => entry.message === "The agent closed a plan that verifies only what works; it was asked once whether the brief calls for more.")
        .length,
      1,
    );
  });

  it("is closed at once when none of its scenarios is a functional one of the level functional", async () => {
    const { proposal: made } = await proposal();
    await add(made, { scenarios: [scenario("a")] });
    assert.match((await add(made, { scenarios: [] })) as string, /^The plan was accepted/);
  });
});

describe("the level of a scenario, held to what its actions went through", () => {
  /** Browser tools of three applications: one opens the address asked, and a click opens the order. */
  const tools = (): ToolDefinition[] =>
    ["shop", "desk", "ledger"].flatMap((application) => {
      let count = 0;
      const tool = (action: string, execute: (args: { url?: string }) => unknown): ToolDefinition => ({
        name: `${application}_${action}`,
        description: action,
        parameters: { type: "object" },
        execute: async (args) => execute(args as { url?: string }),
      });
      const done = (url: string | undefined) => ({
        ...(url === undefined ? {} : { url }),
        code: url === undefined || url.startsWith("http") ? `await ${application}.act(${(count += 1)});` : `await page.goto(${JSON.stringify(url)});`,
      });
      return [
        tool("goto", ({ url = "/orders" }) => done(url)),
        tool("snapshot", () => ({ page: '- heading "Orders"', truncated: false })),
        tool("click", () => done("http://127.0.0.1:3000/orders/1042")),
        tool("fill", () => done(undefined)),
        tool("select_option", () => done(undefined)),
        tool("check", () => done(undefined)),
      ];
    });
  const levels = ["smoke", "functional", "business", "cross-application", "end-to-end"] as const;
  /** A proposal whose agent opened the orders (1), searched (2), opened an order (3), opened the desk (4), clicked there (5), then opened the ledger (6). */
  const explored = async (asked: readonly (typeof levels)[number][] = levels, features?: PlanRules["features"], more: Partial<PlanRules> = {}) => {
    const screens = new ScreenWatch(["shop", "desk", "ledger"], tools());
    const call = (name: string, args: object = {}) =>
      screens
        .tools()
        .find((tool) => tool.name === name)!
        .execute(args);
    await call("shop_goto");
    await call("shop_fill");
    await call("shop_click");
    await call("desk_goto", { url: "/tickets" });
    await call("desk_click");
    await call("ledger_goto");
    const { reads } = await proposal();
    return new PlanProposal(
      { ...RULES, applications: ["shop", "desk", "ledger"], levels: asked, screens, reads, ...(features === undefined ? {} : { features }), ...more },
      new Journal(),
    );
  };
  const at = (level: (typeof levels)[number], actions: number[]) =>
    scenario("a", {
      level,
      data: [],
      steps: [{ action: "Open the orders", actions, expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] }],
    });
  const answered = async (made: PlanProposal, planned: Scenario) => {
    const answer = await made.tool().execute({ scenarios: [planned] });
    return typeof answer === "string"
      ? "kept"
      : (answer as { error: string }).error.split("\n")[0]!.replace(/^Refused \(PLAN-LEVEL\): scenario a is of the level /, "");
  };

  it("keeps a scenario whose actions are those of its level", async () => {
    const kept = [at("smoke", [1]), at("functional", [1, 2]), at("business", [1, 2, 3])];
    for (const planned of kept) assert.equal(await answered(await explored(), planned), "kept", planned.level);
  });

  it("refuses a level the plan is not asked for, and names those asked", async () => {
    assert.equal(
      await answered(await explored(["smoke", "functional"]), at("business", [1, 2, 3])),
      "business, which this plan is not asked for. The levels asked: smoke, functional. Give it one of them, or leave the scenario out and say so in uncovered.",
    );
  });

  it("asks a plan of visual tests about the screens the tests of the repository open and none compares, until a scenario goes through them", async () => {
    const { proposal: made } = await proposal({ visual: true, uncompared: ["shop /basket", "shop /orders"] });
    const told = (await add(made, { scenarios: [scenario("a", { kind: "visual" })] })) as string;
    assert.match(
      told,
      /\nThe tests the repository has open these screens, which no visual test compares: shop \/basket\. Open each and plan its visual scenario, or leave a screen that is not worth comparing\.\n/,
    );
  });

  it("asks a plan of visual tests about the screens the cartography mapped that it never opened, but not those it opened or asks about already", async () => {
    const { proposal: made } = await proposal({
      visual: true,
      uncompared: ["shop /basket"],
      mapped: ["shop /orders", "shop /basket", "shop /help", "shop /terms"],
    });
    const told = (await add(made, { scenarios: [scenario("a", { kind: "visual" })] })) as string;
    assert.match(
      told,
      /\nThe cartography mapped these screens, which you never opened: shop \/help; shop \/terms\. Open each the brief is about and plan its visual scenario, or leave a screen that is not worth comparing\.\n/,
    );
    const { proposal: none } = await proposal({ visual: true });
    assert.doesNotMatch((await add(none, { scenarios: [scenario("a", { kind: "visual" })] })) as string, /The cartography mapped/);
  });

  it("refuses a visual scenario whose compared screen shows what the run wrote, with how to put it back", async () => {
    const refusedFor = async (changes: Partial<PlanRules>, made?: unknown) => {
      const { proposal: planning, screens } = await proposal({ visual: true, ...changes });
      if (made !== undefined) screens.made.note({ session: {}, action: 1, method: "POST", path: "/orders", status: 201, sent: [], body: made });
      await act(screens, "click");
      const answer = await add(planning, { scenarios: [scenario("a", { kind: "visual" })] });
      return typeof answer === "string" ? undefined : /Refused \(PLAN-VISUAL-DATA\): ([^\n]*)/.exec(answer.error)?.[1];
    };
    // A value a test of an earlier pass made up and wrote, shown on the screen compared.
    assert.equal(
      await refusedFor({ writtenEarlier: ["Mira Veldane", "zz"] }),
      'scenario a compares the screen its action 2 leads to, which shows "Mira Veldane": this run wrote it, a test or an agent, and the application held none of it before. A reference taken now holds it, and fails once the data are put back. Remove it from the application, with its API or its screens, open the screen again and cite that action; or leave the scenario out.',
    );
    // The identifier of a record an agent created; one of digits alone is too short a text to be looked for.
    assert.match((await refusedFor({}, { orderId: "ORD-1042" }))!, /which shows "ORD-1042": this run wrote it/);
    assert.equal(await refusedFor({}, { id: 1042 }), undefined);
    // A screen that shows nothing the run wrote, and a plan of other tests, are not refused for it.
    assert.equal(await refusedFor({ writtenEarlier: ["Ada Lovelace"] }), undefined);
    assert.equal(await refusedFor({ visual: false, writtenEarlier: ["Mira Veldane"] }), undefined);
  });

  it("holds a plan of visual tests alone to scenarios of the kind visual", async () => {
    const { proposal: made } = await proposal({ visual: true });
    const refused = (await add(made, { scenarios: [scenario("a"), scenario("b", { kind: "visual" })] })) as { error: string };
    assert.match(
      refused.error,
      /^Refused \(PLAN-VISUAL\): scenario a has the kind other, and this plan is of visual tests alone: the other tests of the brief are written already\. Give it the kind visual .*, or leave it out\.\nNothing else was refused\.\nThe plan holds 1 scenario: b\.\nNext: /,
    );
  });

  it("refuses a smoke test that does more than open an address, and a test of one application whose screens are not those of its level", async () => {
    assert.match(
      await answered(await explored(), at("smoke", [1, 2])),
      /^smoke, and one of its actions does more than open an address: .* or give it the level functional\.$/,
    );
    // A functional test may go through a screen to reach its own: what it expects is on one screen.
    const step = (actions: number[]) => ({ action: "Open the orders", actions, expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] });
    const through = scenario("a", { level: "functional", data: [], steps: [{ ...step([1]), expects: [] }, step([3])] });
    assert.doesNotMatch(await answered(await explored(), through), /^functional, and its steps expect results/);
    assert.match(
      await answered(await explored(), scenario("a", { level: "functional", data: [], steps: [step([1]), step([3])] })),
      /^functional, and its steps expect results on 2 screens \(\/orders, \/orders\/:id\): a functional test verifies the behaviours of one screen\. It may go through other screens to reach that one, and expects nothing there\. Give it the level business /,
    );
    assert.match(
      await answered(await explored(), at("business", [1, 2])),
      /^business, and its actions went through 1 screen \(\/orders\): a business test follows a journey through several screens to its result\. Do the whole journey on the screens and cite its actions, or give it the level functional\.$/,
    );
  });

  it("never suggests a level the plan is not asked for: the scenario is then left out, and said in uncovered", async () => {
    const step = (actions: number[]) => ({ action: "Open the orders", actions, expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] });
    assert.match(
      await answered(await explored(["functional"]), scenario("a", { level: "functional", data: [], steps: [step([1]), step([3])] })),
      /expects nothing there\. Keep the expects of one screen; when it verifies the journey through these screens, leave it out and say in uncovered that it needs a test of the level business, which this plan is not asked for\.$/,
    );
    assert.match(
      await answered(await explored(["smoke"]), at("smoke", [1, 2])),
      /, or leave it out and say in uncovered that it needs a test of the level functional, which this plan is not asked for\.$/,
    );
    assert.match(
      await answered(await explored(["business"]), at("business", [1, 2])),
      /, or leave it out and say in uncovered that it needs a test of the level functional, which this plan is not asked for\.$/,
    );
    assert.match(
      await answered(await explored(["cross-application"]), at("cross-application", [1, 3])),
      /, or leave it out and say in uncovered that it needs a test of the level business, which this plan is not asked for\.$/,
    );
  });

  it("asks the agent about the screens it opened that no scenario goes through, and plans nothing in their place", async () => {
    const told = (await (await explored()).tool().execute({ scenarios: [at("functional", [1])] })) as string;
    assert.match(
      told,
      /\nYou opened these screens, and no scenario goes through them: shop \/orders\/:id[^\n]*\. Is there something of the brief to verify there\? Plan it, or leave a screen the brief is not about\.\n/,
    );
    // Once a scenario goes through a screen, it is asked about no more.
    assert.doesNotMatch((await (await explored()).tool().execute({ scenarios: [at("business", [1, 3])] })) as string, /shop \/orders\/:id/);
  });

  it("asks the agent about what the cartography noted a user does on the screens of its scenarios, which no scenario cites", async () => {
    const features = [
      { application: "shop", item: "/orders § Search an order", screen: "/orders" },
      { application: "shop", item: "/orders § Sort the orders", screen: "/orders" },
      { application: "shop", item: "/orders/:id § Cancel an order", screen: "/orders/:id" },
    ];
    const asked =
      /\nThe cartography noted what a user does on the screens of your scenarios, and no scenario cites it: ([^\n]*)\. For each the brief is about, plan a small functional scenario that does it and cites it in its sources; leave what the brief is not about\.(\n|$)/;
    const told = (await (await explored(levels, features)).tool().execute({ scenarios: [at("functional", [1])] })) as string;
    // A screen no scenario goes through is asked about as a screen: its features wait until one does.
    assert.equal(asked.exec(told)?.[1], "shop /orders § Search an order; shop /orders § Sort the orders");
    const citing = { ...at("functional", [1]), sources: [{ source: "shop", item: "/orders § Search an order" }] };
    assert.equal(
      asked.exec((await (await explored(levels, features)).tool().execute({ scenarios: [citing] })) as string)?.[1],
      "shop /orders § Sort the orders",
    );
    // Without what the cartography noted, nothing is asked of it.
    assert.doesNotMatch((await (await explored()).tool().execute({ scenarios: [at("functional", [1])] })) as string, /The cartography noted/);
  });

  it("tells a plan of the functional level what the cartography noted a user does on a screen never opened, which no test of the run does", async () => {
    const features = [
      { application: "shop", item: "/orders § Search an order", screen: "/orders" },
      { application: "shop", item: "/invoices § Pay an invoice", screen: "/invoices" },
      { application: "shop", item: "/invoices § Refund an invoice", screen: "/invoices" },
    ];
    const undone =
      /\nThe cartography noted what a user does on screens you never opened, and no test of this run does it: ([^\n]*)\. For each the brief is about, open its screen and plan a small functional scenario that does it, cites it in its sources and puts back what it changes; leave what the brief is not about\.(\n|$)/;
    const told = async (rules: Partial<PlanRules>, levels: PlanRules["levels"] = ["functional"]) => {
      const proposal = await explored(levels, features, rules);
      return undone.exec((await proposal.tool().execute({ scenarios: [at("functional", [1])] })) as string)?.[1];
    };
    assert.equal(await told({}), "shop /invoices § Pay an invoice; shop /invoices § Refund an invoice");
    // What a scenario of an earlier pass or round cites is done by a test of the run.
    assert.equal(await told({ citedEarlier: ["shop /invoices § Pay an invoice"] }), "shop /invoices § Refund an invoice");
    // A plan of the visual tests or of another level is not told of it.
    assert.equal(await told({ visual: true }), undefined);
    assert.equal(await told({}, ["business"]), undefined);
  });

  it("holds a test of several applications to how many it acts on, and a test of one application to that one", async () => {
    assert.match(
      await answered(await explored(), at("cross-application", [1, 3])),
      /^cross-application, and its actions were done on one application \(shop\): .* or give it the level business\.$/,
    );
    assert.match(
      await answered(await explored(), at("cross-application", [1, 4, 6])),
      /^cross-application, and its actions were done on 3 applications \(shop, desk, ledger\): .* or give it the level end-to-end\.$/,
    );
    assert.match(
      await answered(await explored(), at("end-to-end", [1, 4])),
      /^end-to-end, and its actions were done on 2 applications \(shop, desk\): .* or give it the level cross-application\.$/,
    );
    assert.match(
      await answered(await explored(), at("end-to-end", [1])),
      /^end-to-end, and its actions were done on one application \(shop\): .* or give it the level business\.$/,
    );
    const alone = (await (await explored()).tool().execute({ scenarios: [at("business", [1, 4])] })) as { error: string };
    assert.match(
      alone.error,
      /^Refused \(PLAN-LOCATOR\): scenario a, step 1, "Open the orders", cites the action 4, done on desk: a test of the level business acts on shop alone\. If the scenario verifies in one application what it did in the other, give it the level cross-application, /,
    );
  });

  it("keeps a test of several applications, does on the tab of each other one what was done on it, and names them in the plan", async () => {
    const made = await explored();
    assert.equal(await answered(made, at("cross-application", [1, 2, 4, 5])), "kept");
    // The plan is closed once the agent confirms it holds no scenario of the other levels asked.
    const doubted = (await made.tool().execute({ scenarios: [] })) as string;
    assert.match(
      doubted,
      /^The plan is not closed yet\. It holds a \(cross-application\)\.\nNo scenario is of the level smoke, which is asked: one scenario of one step that opens the first address/,
    );
    await made.tool().execute({ scenarios: [] });
    const [kept] = made.accepted!.scenarios;
    assert.deepEqual(
      [kept!.application, kept!.applications, kept!.steps[0]!.application, kept!.steps[0]!.code],
      [
        "shop",
        ["desk"],
        "desk",
        [
          'await page.goto("/orders");',
          "await shop.act(1);",
          'await deskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_DESK).href);',
          "await desk.act(1);",
        ],
      ],
    );
    assert.equal(await answered(await explored(), at("end-to-end", [1, 4, 6])), "kept");
  });

  it("refuses a first action on another application that opens no address: its tab is empty", async () => {
    const refused = (await (await explored()).tool().execute({ scenarios: [at("cross-application", [1, 5])] })) as { error: string };
    assert.match(
      refused.error,
      /^Refused \(PLAN-START\): scenario a cites the action 5 \(await desk\.act\(1\);\) as the first it does on desk, and it opens no address: its test opens a tab for desk, empty until an address is opened on it\. Open the address with desk_goto, do the step from there, and cite that action before the action 5\./,
    );
    // Once its address was opened, the test comes back to the tab of an application without opening it again.
    assert.equal(await answered(await explored(), at("cross-application", [1, 4, 2, 5])), "kept");
  });

  it("names, when it asks for more, the levels asked that no scenario is of yet", async () => {
    const made = await explored(["smoke", "functional", "business"]);
    const asked = (await made.tool().execute({ scenarios: [at("functional", [1, 2])] })) as string;
    assert.ok(
      asked.includes("\nNo scenario is of the levels smoke, business yet, among those asked (smoke, functional, business): add those the brief calls for.\n"),
      asked,
    );
    const one = await explored(["smoke", "functional"]);
    const again = (await one.tool().execute({ scenarios: [at("functional", [1, 2])] })) as string;
    assert.ok(again.includes("\nNo scenario is of the level smoke yet, among those asked (smoke, functional): add those the brief calls for.\n"), again);
  });
});

describe("the effect of a scenario on the data of the environment", () => {
  /** Browser tools of the shop whose click saves an order. */
  const tools = (): ToolDefinition[] =>
    ["goto", "snapshot", "click", "fill", "select_option", "check"].map((action) => ({
      name: `shop_${action}`,
      description: action,
      parameters: { type: "object" },
      execute: async () => (action === "snapshot" ? { page: '- heading "Orders"', truncated: false } : { url: "/orders", code: `await page.${action}();` }),
    }));
  const saved = async (changes: Partial<PlanRules> = {}) => {
    const screens = new ScreenWatch(["shop"], tools());
    const call = (name: string, args: object = {}) =>
      screens
        .tools()
        .find((tool) => tool.name === name)!
        .execute(args);
    await call("shop_goto");
    await call("shop_click", { target: { role: "button", name: "Save the order" } });
    await call("shop_click", { target: { role: "link", name: "Orders" } });
    const { reads } = await proposal();
    return new PlanProposal({ ...RULES, screens, reads, ...changes }, new Journal());
  };
  const told = (effect: "read" | "write", actions: number[]) =>
    scenario("a", {
      effect,
      data: [],
      steps: [{ action: "Open the orders", actions, expects: [{ result: "The orders show", shows: ["Orders"], absent: [] }] }],
    });

  it("takes a click that signs in for none that writes: one on an element named so, or one that sends the credentials typed just before", async () => {
    const signing = (): ToolDefinition[] =>
      tools().map((tool) =>
        tool.name === "shop_fill" ? { ...tool, execute: async () => ({ url: "/login", code: "await page.fill(process.env.SHOP_PASSWORD!);" }) } : tool,
      );
    const screens = new ScreenWatch(["shop"], signing());
    const call = (name: string, args: object = {}) =>
      screens
        .tools()
        .find((tool) => tool.name === name)!
        .execute(args);
    // 1 opens the page, 2 clicks a button named to sign in and save, 3 types the password, 4 sends it with a click named to save.
    await call("shop_goto");
    await call("shop_click", { target: { role: "button", name: "Log in and save my session" } });
    await call("shop_fill", { target: { role: "textbox", name: "Password" }, value: "x" });
    await call("shop_click", { target: { role: "button", name: "Save and continue" } });
    const { reads } = await proposal();
    const plan = new PlanProposal({ ...RULES, screens, reads }, new Journal());
    const refused = (await plan.tool().execute({ scenarios: [told("read", [1, 2, 3, 4])] })) as string | { error: string };
    assert.ok(typeof refused === "string" || !refused.error.includes("PLAN-EFFECT"), JSON.stringify(refused));
  });

  it("refuses a scenario said to only read that cites a click whose name says it writes, and keeps it once it says it writes", async () => {
    const refused = (await (await saved()).tool().execute({ scenarios: [told("read", [1, 2])] })) as { error: string };
    assert.match(
      refused.error,
      /^Refused \(PLAN-EFFECT\): scenario a is said to only read the data of the environment, and it cites the action 2 \(await page\.click\(\);\), a click on "Save the order", which may create, change or remove some\. Give it the effect write, /,
    );
    assert.equal(typeof (await (await saved()).tool().execute({ scenarios: [told("write", [1, 2])] })), "string");
    // A click whose name says nothing of the kind is one of a scenario that reads.
    assert.equal(typeof (await (await saved()).tool().execute({ scenarios: [told("read", [1, 3])] })), "string");
  });

  it("refuses a scenario that writes on an application the person asks to leave as found, unless a step restores", async () => {
    const restoring = { action: "Put the order back", actions: [1], restores: true, expects: [{ result: "The orders", shows: ["Orders"], absent: [] }] };
    const writing = (...last: Scenario["steps"]) => scenario("a", { effect: "write", data: [], steps: [...told("write", [1, 2]).steps, ...last] });
    const refused = (await (await saved({ restored: ["shop"] })).tool().execute({ scenarios: [writing()] })) as { error: string };
    assert.match(
      refused.error,
      /Refused \(PLAN-RESTORE\): scenario a writes on shop, where the person asks that the tests leave nothing: add a last step that restores, which puts back all the scenario changed, the data it created too\./,
    );
    const kept = (await (await saved({ restored: ["shop"] })).tool().execute({ scenarios: [writing(restoring)] })) as string | { error: string };
    assert.ok(typeof kept === "string" || !kept.error.includes("where the person asks"), JSON.stringify(kept));
    // Another application left as found asks nothing of it.
    assert.equal(typeof (await (await saved({ restored: ["desk"] })).tool().execute({ scenarios: [told("write", [1, 2])] })), "string");
  });

  it("refuses a scenario that writes, makes go a text it starts from and never brings it back, and keeps one that puts it back", async () => {
    const step = (action: string, actions: number[], shows: string[], absent: string[] = []) => ({
      action,
      actions,
      expects: [{ result: action, shows, absent }],
    });
    const changing = (...last: ReturnType<typeof step>[]) =>
      scenario("a", { effect: "write", data: [], steps: [step("Open the orders", [1], ["Orders"]), step("Rename the list", [2], [], ["Orders"]), ...last] });
    const refused = (await (await saved()).tool().execute({ scenarios: [changing()] })) as { error: string };
    // The data of an application reset before each run come back without a step: the scenario needs none.
    assert.equal(typeof (await (await saved({ reset: ["shop"] })).tool().execute({ scenarios: [changing()] })), "string");
    assert.match(
      refused.error,
      /^Refused \(PLAN-EFFECT\): scenario a finds "Orders" at step 1, makes it go at step 2, and no step after brings it back: its test would pass once, then fail when run again, since what it starts from is gone\. Add a last step that puts it back /,
    );
    // Texts that go at the same step are told in one refusal, as are the refusals of a step that restores them.
    const lines = async (scenarios: Scenario[]) =>
      ((await (await saved()).tool().execute({ scenarios })) as { error: string }).error.split("\n").filter((line) => /PLAN-(EFFECT|RESTORE)/.test(line));
    const two = (...last: Scenario["steps"]) =>
      scenario("a", {
        effect: "write",
        data: [],
        steps: [step("Open the orders", [1], ["Orders", "Order list"]), step("Rename the list", [2], [], ["Orders", "Order list"]), ...last],
      });
    const lostBoth = await lines([two()]);
    assert.equal(lostBoth.length, 1);
    assert.match(lostBoth[0]!, /finds "Orders", "Order list" at step 1, makes them go at step 2, and no step after brings them back/);
    // A text the step names twice is told once.
    const twice = scenario("a", {
      effect: "write",
      data: [],
      steps: [step("Open the orders", [1], ["Orders", "Orders"]), step("Rename the list", [2], [], ["Orders"])],
    });
    assert.match((await lines([twice]))[0]!, /finds "Orders" at step 1, makes it go at step 2/);
    const fromNowhere = await lines([two({ ...step("Give the list its name back", [3], ["Orders", "Order list"]), restores: true })]);
    assert.equal(fromNowhere.length, 1);
    assert.match(fromNowhere[0]!, /^Refused \(PLAN-RESTORE\): step 3 of scenario a restores, and starts with the action 3/);
    const unsaid = await lines([two(step("Give the list its name back", [1, 3], ["Orders", "Order list"]))]);
    assert.match(unsaid[0]!, /makes "Orders", "Order list" go at step 2 and brings them back after, and no step says it restores/);
    // The step that puts it back says it restores, and opens an address: its test runs it even when an earlier step failed.
    const back = (actions: number[], restores?: boolean) => ({
      ...step("Give the list its name back", actions, ["Orders"]),
      ...(restores === undefined ? {} : { restores }),
    });
    const error = async (...last: ReturnType<typeof back>[]) =>
      ((await (await saved()).tool().execute({ scenarios: [changing(...last)] })) as { error: string }).error;
    assert.match(
      await error(back([1, 3])),
      /^Refused \(PLAN-RESTORE\): scenario a makes "Orders" go at step 2 and brings it back after, and no step says it restores: a test that fails before the end would leave the data changed\. Give "restores": true to the step that puts it back, after step 2/,
    );
    assert.match(
      await error(back([3], true)),
      /^Refused \(PLAN-RESTORE\): step 3 of scenario a restores, and starts with the action 3 \(await page\.click\(\);\), which opens no address: its test runs that step even when an earlier step failed, wherever the page then is\. Open the address it starts from with shop_goto/,
    );
    // A step that restores leaves what the scenario started from, not what it wrote itself.
    const kept = (found: string[]) =>
      scenario("a", {
        effect: "write",
        data: [],
        steps: [
          step("Open the orders", [1], found),
          step("Rename the list", [2], ["Order saved"]),
          { ...step("Put it back", [1, 3], ["Order saved"]), restores: true },
        ],
      });
    const keeping = async (found: string[]) => ((await (await saved()).tool().execute({ scenarios: [kept(found)] })) as { error: string }).error;
    assert.match(
      await keeping(["Orders"]),
      /Refused \(PLAN-RESTORE\): step 3 of scenario a restores, and expects "Order saved", which the scenario wrote itself after it started: it puts nothing back, and the next run would not find what step 1 expects\. Put back on the screens what the scenario starts from, and expect that in the step\. What it starts from: "Orders"\.\n/,
    );
    assert.match(await keeping([]), /and expect that in the step\.\n/);
    const restores = async (scenarios: Scenario[]) => String(((await (await saved()).tool().execute({ scenarios })) as { error?: string }).error);
    // A text a screen showed before the scenario wrote anything is no text it wrote, though its start does not expect it.
    const shownBefore = scenario("a", {
      effect: "write",
      data: [],
      steps: [step("Open the orders", [1], []), step("Rename the list", [2], ["Orders"]), { ...step("Put it back", [1, 3], ["Orders"]), restores: true }],
    });
    assert.doesNotMatch(await restores([shownBefore]), /PLAN-RESTORE/);
    // The step that restores may find what the scenario wrote before it puts it back: what it leaves is what its last expect finds.
    const checkedFirst = {
      ...kept(["Orders"]),
      steps: [
        ...kept(["Orders"]).steps.slice(0, 2),
        {
          action: "Put it back",
          actions: [1, 3],
          restores: true,
          expects: [
            { result: "The new name shows", shows: ["Order saved"], absent: [] },
            { result: "The name is back", shows: ["Orders"], absent: [] },
          ],
        },
      ],
    };
    assert.doesNotMatch(await restores([checkedFirst]), /PLAN-RESTORE/);
    // A scenario that writes and leaves what it starts from as it is has nothing to put back.
    const adding = scenario("a", { effect: "write", data: [], steps: [step("Open the orders", [1], ["Orders"]), step("Save an order", [2], ["Orders"])] });
    assert.equal(typeof (await (await saved()).tool().execute({ scenarios: [adding] })), "string");
    const restoring = await saved();
    assert.equal(typeof (await restoring.tool().execute({ scenarios: [changing(back([1, 3], true))] })), "string");
    assert.equal(typeof (await restoring.tool().execute({ scenarios: [] })), "string");
    assert.deepEqual(
      restoring.accepted!.scenarios[0]!.steps.map((kept) => kept.restores),
      [undefined, undefined, true],
    );
    // A scenario that only reads puts nothing back.
    const reading = scenario("a", { data: [], steps: [{ ...step("Open the orders", [1], ["Orders"]), restores: true }] });
    assert.match(
      ((await (await saved()).tool().execute({ scenarios: [reading] })) as { error: string }).error,
      /^Refused \(PLAN-RESTORE\): scenario a is said to only read the data of the environment, and one of its steps says it restores/,
    );
    // What a step shows once the scenario wrote is its own: taking it away again is none of what it starts from.
    const own = scenario("a", {
      effect: "write",
      data: [],
      steps: [step("Save an order", [1, 2], []), step("See it", [3], ["Orders"]), step("Remove it", [3], [], ["Orders"])],
    });
    assert.equal(typeof (await (await saved()).tool().execute({ scenarios: [own] })), "string");
    // Without a click whose name says it writes, what the scenario starts from is what its first step finds.
    const quiet = scenario("a", { effect: "write", data: [], steps: [step("Open the orders", [1], ["Orders"]), step("Leave", [3], [], ["Orders"])] });
    assert.match(
      ((await (await saved()).tool().execute({ scenarios: [quiet] })) as { error: string }).error,
      /^Refused \(PLAN-EFFECT\): scenario a finds "Orders" at step 1, makes it go at step 2/,
    );
  });
});

describe("the start of a scenario that writes, looked at again by the harness", () => {
  /** Browser tools of a shop whose list shows an order until a click on Save renames it. */
  const shop = () => {
    const state = { renamed: false, down: false };
    const tool = (action: string, execute: (args: { url?: string; target?: { name?: string } }) => unknown): ToolDefinition => ({
      name: `shop_${action}`,
      description: action,
      parameters: { type: "object" },
      execute: async (args) => execute(args as { url?: string }),
    });
    return {
      state,
      tools: [
        tool("goto", ({ url = "/orders" }) => {
          if (state.down) throw new Error("The page did not answer.");
          return { url, code: `await page.goto(${JSON.stringify(url)});` };
        }),
        tool("snapshot", () => ({ page: `- heading "Orders"\n- row "${state.renamed ? "ORD-2000" : "ORD-1042"} Mira Veldane"`, truncated: false })),
        tool("click", ({ target }) => {
          state.renamed = target?.name === "Save";
          return { code: `await page.getByRole("button", { name: "${target?.name}" }).click();` };
        }),
        // The reference of an account is typed from the environment, as the real tool types it.
        tool("fill", () => ({ code: 'await page.getByRole("textbox", { name: "Password", exact: true }).fill(process.env.SHOP_PASSWORD!);' })),
        ...["select_option", "check"].map((action) => tool(action, () => ({ code: `await page.${action}();` }))),
      ],
    };
  };
  const explored = async (changes: Partial<PlanRules> = {}) => {
    const { state, tools } = shop();
    const screens = new ScreenWatch(["shop"], tools);
    const call = (name: string, args: object = {}) =>
      screens
        .tools()
        .find((tool) => tool.name === name)!
        .execute(args);
    const journal = new Journal();
    const { reads } = await proposal();
    const made = new PlanProposal({ ...RULES, screens, reads, ...changes }, journal);
    return { state, call, journal, made };
  };
  const step = (action: string, actions: number[], shows: string[], absent: string[] = []) => ({
    action,
    actions,
    expects: [{ result: action, shows, absent }],
  });
  /** Opens the orders (1), renames the order with Save (2), then opens them again and puts its name back with Undo (3), in a step that restores. */
  const renaming = scenario("a", {
    effect: "write",
    data: [],
    steps: [
      step("Open the orders", [1], ["ORD-1042"]),
      step("Rename the order", [2], ["ORD-2000"], ["ORD-1042"]),
      { ...step("Give it its name back", [1, 3], ["ORD-1042"], ["ORD-2000"]), restores: true },
    ],
  });

  /** The agent opens the orders (1), renames the order (2), puts its name back (3), then renames it again (4), which no step cites. */
  const changedAgain = async (changes: Partial<PlanRules> = {}) => {
    const given = await explored(changes);
    await given.call("shop_goto", { url: "/orders" });
    await given.call("shop_click", { target: { role: "button", name: "Save" } });
    await given.call("shop_click", { target: { role: "button", name: "Undo" } });
    await given.call("shop_click", { target: { role: "button", name: "Save" } });
    return given;
  };

  it("refuses the plan when the page the scenario starts on no longer shows what its first step finds, and says what the harness saw", async () => {
    const { journal, made } = await changedAgain();
    const refused = (await made.tool().execute({ scenarios: [renaming] })) as { error: string };
    assert.match(
      refused.error,
      /^Refused \(PLAN-EFFECT\): scenario a starts from "ORD-1042" at step 1, and the harness, which opened \/orders again, no longer finds it there: what you changed while you explored is still changed, and the test would fail at its first step\. Put it back on the screens, [^]* If it cannot be put back, start the scenario from what the page shows now\./,
    );
    assert.ok(journal.entries().some((entry) => entry.message === 'The harness opened /orders of shop again: it no longer shows "ORD-1042".'));
  });

  it("looks at it again whatever the gates refuse in the other scenarios, and tells both at once", async () => {
    const { made } = await changedAgain();
    const journey = scenario("b", { level: "business", steps: [step("Open the orders", [1], ["Orders"])] });
    const refused = (await made.tool().execute({ scenarios: [journey, renaming] })) as { error: string };
    assert.deepEqual(
      [...refused.error.matchAll(/^Refused \((PLAN-[A-Z]+)\): scenario (\w)/gm)].map((match) => `${match[1]} ${match[2]}`),
      ["PLAN-LEVEL b", "PLAN-EFFECT a"],
    );
  });

  it("keeps the plan of an application whose data are reset before each run: the reset brings back what the exploration changed", async () => {
    const { made } = await changedAgain({ reset: ["shop"] });
    assert.equal(typeof (await made.tool().execute({ scenarios: [renaming] })), "string");
  });

  it("names every text the page no longer shows", async () => {
    const { made } = await changedAgain();
    const both = { ...renaming, steps: [step("Open the orders", [1], ["ORD-1042", "ORD-1042 Mira Veldane"]), ...renaming.steps.slice(1)] };
    assert.match(
      ((await made.tool().execute({ scenarios: [both] })) as { error: string }).error,
      /^Refused \(PLAN-EFFECT\): scenario a starts from "ORD-1042", "ORD-1042 Mira Veldane" at step 1, and the harness, which opened \/orders again, no longer finds them there/,
    );
  });

  it("keeps the plan once what was changed is put back, and holds it to nothing when the page cannot be read or its first step does more than open it", async () => {
    const back = await explored();
    await back.call("shop_goto", { url: "/orders" });
    await back.call("shop_click", { target: { role: "button", name: "Save" } });
    await back.call("shop_click", { target: { role: "button", name: "Undo" } });
    assert.equal(typeof (await back.made.tool().execute({ scenarios: [renaming] })), "string");
    const down = await changedAgain();
    down.state.down = true;
    assert.equal(typeof (await down.made.tool().execute({ scenarios: [renaming] })), "string");
    const acting = await changedAgain();
    const first = { ...renaming, steps: [{ ...renaming.steps[0]!, actions: [1, 3] }, renaming.steps[1]!, renaming.steps[2]!] };
    assert.equal(typeof (await acting.made.tool().execute({ scenarios: [first] })), "string");
    // A text expected gone from another screen than the one that showed it did not go: that screen never showed it.
    const moved = await explored();
    await moved.call("shop_goto", { url: "/orders" });
    await moved.call("shop_click", { target: { role: "button", name: "Save" } });
    await moved.call("shop_click", { target: { role: "button", name: "Undo" } });
    await moved.call("shop_goto", { url: "/customers" });
    const elsewhere = {
      ...renaming,
      steps: [step("Open the orders", [1], ["ORD-1042"]), step("Open the customers", [4], ["Orders"], ["ORD-1042"])],
    };
    // Its level is refused, being of two screens; its effect is not.
    assert.doesNotMatch(((await moved.made.tool().execute({ scenarios: [elsewhere] })) as { error: string }).error, /PLAN-EFFECT/);
    // A step whose screen is not known, such as one that cites no action, is compared all the same.
    const unknown = { ...renaming, steps: [step("Open the orders", [1], ["ORD-1042"]), step("Rename the order", [], [], ["ORD-1042"])] };
    assert.match(((await moved.made.tool().execute({ scenarios: [unknown] })) as { error: string }).error, /no step after brings it back/);
    // Once the agent signed in, the page the harness reads is not the one a test starts on, signed out.
    const signedIn = await changedAgain();
    await signedIn.call("shop_fill", { target: { label: "Password" }, value: { account: "demo", field: "password" } });
    assert.equal(typeof (await signedIn.made.tool().execute({ scenarios: [renaming] })), "string");
  });
});
