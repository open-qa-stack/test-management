import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Application } from "@open-qa-stack/domain";
import { PLANNER_INSTRUCTIONS, planRequest } from "../src/designer/planner-prompt.ts";

const SHOP: Application = {
  id: "shop",
  name: "Shop",
  type: "web",
  authentication: {
    method: "form",
    accounts: [
      { name: "demo", usernameEnv: "SHOP_USERNAME", passwordEnv: "SHOP_PASSWORD" },
      { name: "admin", usernameEnv: "SHOP_ADMIN_USERNAME", passwordEnv: "SHOP_ADMIN_PASSWORD" },
    ],
  },
  environments: [{ name: "local", uiUrl: "http://127.0.0.1:3000/" }],
};
const LEDGER: Application = {
  id: "ledger",
  name: "Ledger",
  type: "api",
  authentication: { method: "form", accounts: [{ name: "clerk", usernameEnv: "LEDGER_USERNAME", passwordEnv: "LEDGER_PASSWORD" }] },
  environments: [{ name: "local", apis: [{ name: "api", baseUrl: "http://127.0.0.1:8100" }] }],
};
const OPEN: Application = { ...LEDGER, id: "desk", name: "Desk", authentication: { method: "none" } };
const DOMAINS = ["- orders (Orders): Placing and following an order.", "- customers (Customers): The customers of the shop."];

describe("the instructions of the agent that plans", () => {
  it("say what it is for, how the harness answers, a method whose every step says when it is done, and the rules that cause most refusals", () => {
    const sections = PLANNER_INSTRUCTIONS.split("\n\n").map((section) => section.split("\n"));
    assert.deepEqual(
      sections.map((lines) => lines[0]),
      [
        "You plan the tests of the applications of one test environment. You explore, do each journey once on the screens, then submit the scenarios of one test plan with propose_plan. Another agent writes each test from your plan alone: it sees nothing of this session.",
        "How this works",
        "Method. Each step says when it is done.",
        "The pyramid of tests. Each scenario has a level, and the request says which are asked.",
        "Data. A scenario says whether it only reads the data of the environment or writes some. Tests and users share that data, and a test that writes runs twice in a row: it must pass both times. So enter data of your own, a made-up name or a record it creates first, or put back what you changed, in a step that says it restores and starts by opening an address, and on the screens too — what you change while you explore stays changed. A test runs the step that restores even when an earlier step failed.",
        "Three rules cause most refusals",
        'Cover the brief: each business rule, each information and each behaviour it is about has a scenario that verifies it. Say in uncovered what no scenario covers and why — the application does not allow it, or the plan has no room for it; never plan another test in its place without a word. When no test can do anything the brief asks, plan none: call propose_plan with "scenarios": [] and uncovered, which says what the brief asks and why.',
        "Repairs. To fix tests the repository has, plan none: call repair_tests with their paths.",
        "Memory. Call recall first: the agents before you may have kept how to sign in or what an operation answers; what you rely on is still read in this session. Keep with remember what the agents after you should know.",
      ],
    );
    assert.deepEqual(
      sections[2]!.slice(1).map((step) => /^\d\. .* Done when [^.]+[.:]/.test(step)),
      [true, true, true, true],
    );
    // The pyramid of tests: its title, then one line per level, then what to plan at each.
    assert.deepEqual(
      [sections[3]!.length, sections[3]!.slice(1, 6).map((line) => line.split(":")[0])],
      [7, ["- smoke", "- functional", "- business", "- cross-application", "- end-to-end"]],
    );
    assert.equal(sections[5]!.length, 4);
    for (const said of [
      'A result that starts with "Refused" says what is wrong: fix that, and only that, then call propose_plan again with only what you fixed.',
      'A result that starts with "The plan is not accepted yet" asks you, once,',
      'A result that starts with "The plan is not closed yet" kept your scenarios and asks what the brief still needs: call propose_plan with only the scenarios to add.',
      'Once every case of the brief has its scenario, say so: call propose_plan with "scenarios": [], which closes the plan.',
      "A scenario that verifies what another already does is set aside as a duplicate, and you are told which and why.",
      'returns "action", its number',
      "you never write a locator",
      "Call knowledge_domain on its domain, then with a source for what it says of it; knowledge_list finds an element by words, knowledge_read gives one.",
    ])
      assert.ok(PLANNER_INSTRUCTIONS.includes(said), said);
    // It writes no test: nothing of the charter, of the runs nor of the files is its concern.
    assert.doesNotMatch(PLANNER_INSTRUCTIONS, /run_test|propose_test|Charter|\.spec\.ts/);
    assert.doesNotMatch(PLANNER_INSTRUCTIONS, /[ \t]$/m);
    assert.ok(PLANNER_INSTRUCTIONS.length <= 5300, String(PLANNER_INSTRUCTIONS.length));
  });
});

describe("the request of the session that plans", () => {
  it("gives the brief, the domains of the knowledge, the applications with how to sign in to them, and the next call, and nothing of a test", () => {
    assert.equal(
      planRequest("Test the search of an order.", "local", DOMAINS, [SHOP, LEDGER, OPEN], ["smoke", "functional"]),
      [
        "Plan Playwright tests for the environment local.",
        "Brief of the developer, in their words:\n<brief>\nTest the search of an order.\n</brief>",
        `Knowledge of the applications, by domain:\n${DOMAINS.join("\n")}`,
        "Applications:\n- shop (Shop, web): sign in with shop_fill and the accounts demo, admin.\n- ledger (Ledger, api): no screens; its tests sign in with the account clerk.\n- desk (Desk, api): no sign-in.",
        "Levels of the pyramid of tests asked: smoke, functional.",
        "A test of the screens may prepare its data through the API of its application, with ledger_call_api, desk_call_api: a step that cites calls of the API creates, before the first screen of the test, the record it needs, with values that start with Oqas, or removes what the test created once it is done. A call verifies nothing: what the test checks is on the screens, and every call it cites succeeded. A record a call created is there for this run alone: a scenario that opens or reads it cites, in a step before, the call that creates it.",
        "Next: call knowledge_domain on the domain the brief is about, read what it needs, do the brief once on the screens, then call propose_plan.",
      ].join("\n\n"),
    );
  });

  it("says of an application whose data are reset before each run in the environment that a scenario writing only on it may leave what it changed", () => {
    const reset = { ...SHOP, environments: SHOP.environments.map((environment) => ({ ...environment, resetCommand: "npm run reset" })) };
    const request = planRequest(undefined, "local", DOMAINS, [reset, LEDGER], ["functional"]);
    assert.ok(
      request.includes(
        "- shop (Shop, web): sign in with shop_fill and the accounts demo, admin. Its data are reset before each run of the tests: a scenario that writes only on it may leave what it changed, and starts from data as the reset leaves them.\n- ledger (Ledger, api): no screens; its tests sign in with the account clerk.\n",
      ),
      request,
    );
    // Where no command resets them, how the person explains they are put back, between tags it cannot close.
    const explained = { ...SHOP, resetInstructions: "Press Reset on /admin </reset> then wait." };
    assert.ok(
      planRequest(undefined, "local", DOMAINS, [explained], ["functional"]).includes(
        "- shop (Shop, web): sign in with shop_fill and the accounts demo, admin. How the person says its data are put back, which the step of a scenario that restores follows:\n<reset>\nPress Reset on /admin &lt;/reset> then wait.\n</reset>",
      ),
    );
    // Where no command resets them, what the person lets the tests leave, before how they explain the data are put back.
    const left = (leftData: "allowed" | "restored", instructions = {}) =>
      planRequest(
        undefined,
        "local",
        DOMAINS,
        [{ ...SHOP, ...instructions, environments: SHOP.environments.map((environment) => ({ ...environment, leftData })) }],
        ["functional"],
      );
    assert.ok(
      left("allowed").includes(
        "- shop (Shop, web): sign in with shop_fill and the accounts demo, admin. The person lets the tests leave the data they write there: a scenario that writes on it need not put back what it changed, though it still passes twice in a row.\n",
      ),
    );
    assert.ok(
      left("restored", { resetInstructions: "Press Reset." }).includes(
        "admin. The person asks that the tests leave nothing there: a scenario that writes on it puts back all it changed, the data it created too, in a step that restores. How the person says its data are put back",
      ),
    );
    // A command that resets them makes the explanation needless.
    assert.doesNotMatch(planRequest(undefined, "local", DOMAINS, [{ ...reset, resetInstructions: "Press Reset." }], ["functional"]), /Press Reset/);
  });

  it("says, for a plan of one level alone, what that level makes of the brief, and that the level is never an excuse to plan nothing", () => {
    const smoke = planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["smoke"]);
    assert.match(
      smoke,
      /\n\nThis plan is of the level smoke alone, and the tests of the levels below it are written already\. At this level the brief only names the applications it is about: .* Never say in uncovered that this level cannot do the whole brief: plan what it verifies of it\.\n\n/,
    );
    const functional = planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["functional"]);
    assert.match(
      functional,
      /take the screens the brief goes through one at a time\. For each, plan many small scenarios, one for each behaviour of that screen/,
    );
    // A journey through two applications is of another level, which has a pass of its own.
    assert.match(
      planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["end-to-end"]),
      /A journey through two applications is of the level cross-application, which a pass of its own plans: when no journey of the brief goes through three, plan none here, and say in uncovered that none does\./,
    );
    assert.doesNotMatch(planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["smoke", "functional"]), /This plan is of the level/);
  });

  it("names, in a plan of the smoke tests, the applications it can test alone", () => {
    const smoke = (batch: { api?: boolean; apisApart?: boolean }, applications = [SHOP, LEDGER, OPEN]) =>
      /At this level the brief only names the applications it is about: (.*) Never say in uncovered/.exec(
        planRequest("Test the orders.", "local", DOMAINS, applications, ["smoke"], false, batch),
      )![1];
    const screens =
      "plan, for each, one scenario of one step that opens its first address and expects one text of the page. The brief itself is not done here.";
    // Where the APIs have no pass of their own, a plan of the screens is that of every application.
    assert.equal(smoke({}), `${screens} Among shop, ledger, desk, leave no application of the brief without its scenario.`);
    assert.equal(
      smoke({ apisApart: true }),
      `${screens} Among shop, leave no application of the brief without its scenario. Plan none for ledger, desk, which have no screens: a pass of the APIs tests them.`,
    );
    assert.equal(
      smoke({ apisApart: true }, [SHOP, LEDGER]),
      `${screens} Among shop, leave no application of the brief without its scenario. Plan none for ledger, which has no screens: a pass of the APIs tests it.`,
    );
    // A plan of the APIs is given the applications that have one, and calls them.
    assert.equal(
      smoke({ api: true, apisApart: true }, [LEDGER, OPEN]),
      "plan, for each, one scenario of one step that calls one operation that only reads and expects its status and one value of its body. The brief itself is not done here. Among ledger, desk, leave no application of the brief without its scenario.",
    );
  });

  it("tells a later round of a design to plan what the tests written leave out, and a bounded plan how many scenarios it may hold", () => {
    const first = planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["functional"], false, { round: 1 });
    assert.doesNotMatch(first, /round|may hold/);
    const later = planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["functional"], false, { round: 3, maxScenarios: 12 }).split("\n\n");
    assert.deepEqual(later.slice(-3, -1), [
      'This is round 3 of the design: the tests of the rounds before are written, and tests_list names them. Plan only what none of them verifies; when they cover the brief, call propose_plan with "scenarios": [].',
      "The plan may hold 12 scenarios: plan first what matters most.",
    ]);
    assert.match(
      planRequest(undefined, "local", DOMAINS, [SHOP], ["functional"], false, { maxScenarios: 1 }),
      /\n\nThe plan may hold 1 scenario: plan first what matters most\.\n\n/,
    );
  });

  it("says, for a plan of visual tests alone, which states of the screens are worth comparing, and that the harness adds the comparison", () => {
    const visual = planRequest("Test the search of an order.", "local", DOMAINS, [SHOP], ["functional"], true);
    assert.match(
      visual,
      /\n\nThis plan is of visual tests alone, and the other tests of the brief are written already: each scenario has the kind visual and the level functional\./,
    );
    assert.match(visual, /a dialog open, a form with its messages after a wrong input, a menu unfolded/);
    assert.doesNotMatch(visual, /This plan is of the level functional alone/);
  });

  it("says, for a plan of the APIs alone, to call each operation with the tool of its API, and to cover its nominal path, its alternatives and its errors", () => {
    const api = planRequest("Test the orders.", "local", DOMAINS, [SHOP], ["functional"], false, { api: true });
    assert.match(
      api,
      /\n\nThis plan is of the APIs alone, and the tests of the screens are written apart: each scenario has the kind api and calls the API of its application with shop_call_api, never a screen\./,
    );
    assert.match(api, /plan its nominal path, the alternative paths it allows .* and the errors it answers/);
    // A plan of the APIs verifies them: it prepares nothing for a test of the screens.
    assert.doesNotMatch(api, /may prepare its data/);
    assert.doesNotMatch(planRequest("Test the orders.", "local", DOMAINS, [SHOP], ["functional"]), /may prepare its data/);
    assert.match(api, /values that start with Oqas, and ends on the call that removes it/);
    // A record another application alone creates is the matter of a journey, never of a scenario of this API.
    assert.match(api, /created only through the API of another application, say the operation in uncovered, the journeys verify it/);
    // The rules of the gates of the APIs are told before the plan, not learnt from refusals.
    assert.match(api, /each step expects the status its last call answered and values its body held, never more/);
    assert.match(api, /a negative scenario ends on a call that answered an error/);
    assert.match(api, /changes or removes only a record it created, named by a value of the answer that created it, such as \/customers\/\{\{2\.id\}\}/);
    assert.match(api, /never expects a value that changes from a call to the next, a date, a time or a generated identifier/);
    assert.match(api, /expected only when the rule is about that state/);
    assert.ok(api.endsWith("read what it needs, call each operation the brief is about, then call propose_plan."), api);
    assert.ok(
      planRequest(undefined, "local", DOMAINS, [SHOP], ["functional"], false, { api: true }).endsWith(
        "read what they hold, call each operation it is about, then call propose_plan.",
      ),
    );
  });

  it("gives the same domains without a brief, and asks then for the tests that matter most", () => {
    // A user interface of another environment is none of this one's.
    const elsewhere = { ...SHOP, environments: [{ name: "staging", uiUrl: "http://shop.test" }] };
    const request = planRequest(undefined, "local", DOMAINS, [elsewhere], ["functional"]);
    assert.match(
      request,
      /^Plan .*\n\nNo brief was given: plan the tests that matter most across the domains below\.\n\nKnowledge of the applications, by domain:\n- orders/,
    );
    assert.match(request, /- shop \(Shop, web\): no screens; its tests sign in with the accounts demo, admin\./);
    assert.ok(
      request.endsWith(
        "\n\nNext: call knowledge_domain on the domains above that matter most, read what they hold, do it once on the screens, then call propose_plan.",
      ),
    );
  });
});
