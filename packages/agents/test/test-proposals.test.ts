import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vitest";
import {
  DATABASE_CLEANUP,
  DATABASE_CLEANUP_PACKAGES,
  FinalToolResult,
  type Block,
  type Knowledge,
  type PlannedScenario,
  type TestCheck,
  type TestRunner,
  type ToolDefinition,
} from "@open-qa-stack/domain";
import { Journal } from "../src/common/journal.ts";
import { ScreenWatch } from "../src/designer/screen-watch.ts";
import { skeleton } from "../src/designer/scenario-sheet.ts";
import { withTags } from "../src/designer/scenario-tags.ts";
import { SourceWatch } from "../src/designer/source-watch.ts";
import { locatorsOf } from "../src/designer/spec-rules.ts";
import type { CoherenceJudge } from "../src/designer/coherence-judge.ts";
import type { QualityJudge } from "../src/designer/quality-judge.ts";
import type { CoherenceFinding } from "../src/designer/design-state.ts";
import { TestProposals, type ProposalRules } from "../src/designer/test-proposals.ts";
import { CleanupTrials } from "../src/designer/cleanup-trials.ts";
import { CleanupPostScript } from "../src/designer/cleanup-post-script.ts";
import { WrittenFiles } from "../src/designer/written-files.ts";
import type { CleanupTrial } from "@open-qa-stack/tools";

const root = mkdtempSync(join(tmpdir(), "oqas-proposals-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const STARTED = "2026-11-13T10:00:00.000Z";

/** The identifier the harness gives each new test of these scenarios. */
const ID = "5e1f0a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

/** A scenario of an application whose one step opens it and expects its heading. */
const scenario = (application: string, sources: readonly string[]): PlannedScenario => ({
  id: "open-ledger",
  title: "Open the ledger",
  intent: "Verifies that the ledger opens.",
  kind: "other",
  level: "functional",
  effect: "read",
  case: "nominal",
  application,
  domain: "ledger",
  feature: "listing",
  sources: sources.map((source) => ({ source })),
  data: [],
  steps: [{ action: "Open the ledger", code: [], expects: [{ result: "The ledger shows", shows: ["Ledger"], absent: [], elements: [] }] }],
});

/** When the tests of these scenarios are classed. */
const NOW = "2026-11-13T11:00:00.000Z";
/** What the tests are checked against, with the runner given. */
const rules = (runner: TestRunner): ProposalRules => ({
  repositoryRoot: root,
  appsDir: "apps",
  testsDir: "tests",
  addresses: [],
  variables: ["OQAS_ENVIRONMENT", "SHOP_USERNAME", "SHOP_PASSWORD"],
  secrets: [],
  runner,
  packages: ["@playwright/test"],
  screenshots: false,
  now: () => new Date(NOW),
  newId: () => ID,
});
/** A session that sees no screen and reads no source. */
const BLIND = { screens: new ScreenWatch([], []), reads: new SourceWatch([], [], []) };

/** A tool that returns nothing of note. */
/** What the harness answers a call that closes the scenario: the result ends the turn, and the model is not called again. */
const closing = (answer: unknown): string => {
  assert.ok(answer instanceof FinalToolResult, `the scenario is not closed: ${JSON.stringify(answer)}`);
  return answer.value as string;
};
const tool = (name: string, result: unknown = {}): ToolDefinition => ({ name, description: name, parameters: { type: "object" }, execute: async () => result });

/** The browser tools of the shop, whose page shows its heading. */
const shopTools = () => [
  tool("shop_goto"),
  tool("shop_snapshot", { page: '- heading "Ledger"', truncated: false }),
  ...["click", "fill", "select_option", "check"].map((action) => tool(`shop_${action}`)),
];

/** The text of a skeleton whose steps open the ledger, as the agent fills it with the line the browser tools return. */
const acted = (content: string) => content.replace(/(\/\/ Do: [^\n]*\n)/g, '$1    await page.goto("/ledger");\n');

/** A runner whose every test fails on an assertion at the first step. */
const failing: TestRunner = {
  run: async (test) => ({
    startedAt: STARTED,
    tests: [{ id: test.path, verdict: "failed", reason: "Error: expect(locator).toBeVisible() failed", failedStep: "1. Open the ledger" }],
  }),
};

/**
 * What the agent is told of a second run of the test of a scenario, the first having failed and the agent
 * having looked at nothing since: it saw the page of the shop before the first.
 */
async function secondRun(
  application: string,
  cited: readonly string[],
  sources: readonly Pick<Knowledge, "id" | "type">[],
  tools: readonly ToolDefinition[],
): Promise<unknown> {
  const screens = new ScreenWatch(["shop"], shopTools());
  const reads = new SourceWatch(sources, tools, []);
  const planned = scenario(application, cited);
  const proposals = new TestProposals(rules(failing), new Journal(), { scenarios: [planned] });
  proposals.begin({ screens, reads });
  const content = acted(skeleton(planned, false));
  await screens
    .tools()
    .find((tool) => tool.name === "shop_snapshot")!
    .execute({});
  await proposals.trialTool().execute({ content });
  return proposals.trialTool().execute({ content: `${content}// again\n` });
}

/** The advice of a refusal for TEST-LOOK; none when the run was not refused for it. */
const advice = (told: unknown) =>
  /Refused \(TEST-LOOK\): look before you run again\. (.*)\n/.exec(typeof told === "object" && told !== null && "error" in told ? String(told.error) : "")?.[1];

describe("the identifier of the test of a scenario", () => {
  it("is the one the test it repairs bears, the same for each of its texts", async () => {
    const borne = "0b1c2d3e-4f50-4617-8899-aabbccddeeff";
    const planned = scenario("ledger", []);
    const ran: string[] = [];
    const runner: TestRunner = { run: async (test) => (ran.push(test.content), failing.run(test)) };
    const repaired = { path: "apps/ledger/tests/ledger/listing/open-ledger.spec.ts", content: withTags(acted(skeleton(planned, false)), planned, borne) };
    const proposals = new TestProposals({ ...rules(runner), repairs: new Map([[planned.id, repaired]]) }, new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: repaired.content });
    assert.deepEqual(ran, [repaired.content]);
    assert.ok(!ran[0]!.includes(ID));
  });
});

describe("a run that failed on a page that asks to sign in", () => {
  /** A runner whose every test fails at its first step, on the page given. */
  const failingOn = (page: string): TestRunner => ({
    run: async (test) => ({
      startedAt: STARTED,
      tests: [{ id: test.path, verdict: "failed", reason: "Error: expect(locator).toBeVisible() failed", failedStep: "1. Open the ledger", page }],
    }),
  });
  const login = '- heading "Log in"\n- textbox "Email"\n- textbox "Password"\n- button "Log in"';
  const told = async (page: string, signs: boolean) => {
    const screens = new ScreenWatch(["shop"], shopTools());
    const planned = scenario("shop", []);
    const proposals = new TestProposals(rules(failingOn(page)), new Journal(), { scenarios: [planned] });
    proposals.begin({ screens, reads: new SourceWatch([], [], []) });
    await screens
      .tools()
      .find((tool) => tool.name === "shop_snapshot")!
      .execute({});
    const content = acted(skeleton(planned, false));
    // A test that signs in types the credential from the environment, here on an element the screens showed.
    const signed = signs
      ? content.replace(
          'await page.goto("/ledger");',
          'await page.getByRole("heading", { name: "Ledger" }).fill(process.env.SHOP_PASSWORD!);\n    await page.goto("/ledger");',
        )
      : content;
    const answer = (await proposals.trialTool().execute({ content: signed })) as string | { error: string };
    return typeof answer === "string" ? answer : answer.error;
  };

  it("says the test starts signed out when it signs in nowhere, and nothing of it otherwise", async () => {
    assert.match(await told(login, false), /The page at the failure asks to sign in: the test starts signed out, and signs in nowhere\./);
    const signedIn = await told(login, true);
    assert.match(signedIn, /^Run of the file: failed/);
    assert.doesNotMatch(signedIn, /asks to sign in/);
    assert.doesNotMatch(await told('- heading "Ledger"', false), /asks to sign in/);
  });
});

describe("how the agent is told to look at what a failed run did", () => {
  const logs = { id: "ledger-logs", type: "logs" as const };
  const code = { id: "ledger-code", type: "source-code" as const };
  const guide = { id: "guide", type: "document" as const };
  const specs = { id: "specs", type: "document" as const };
  const sourceTools = [tool("ledger_logs_read_logs"), tool("ledger_code_search"), tool("guide_read_section"), tool("specs_read_section")];

  it("names the snapshot of an application with screens, and the logs when a source holds them", async () => {
    assert.equal(
      advice(await secondRun("shop", [], [logs], sourceTools)),
      'Take shop_snapshot at the step that failed ("1. Open the ledger"), or read the logs since 2026-11-13T10:00:00.000Z with ledger_logs_read_logs.',
    );
  });

  it("names the logs and the code of an application without screens, or else the sources its scenario cites, or else every source", async () => {
    assert.equal(
      advice(await secondRun("ledger", [], [logs, code, guide], sourceTools)),
      'Read the logs since 2026-11-13T10:00:00.000Z with ledger_logs_read_logs, or read the source code with ledger_code_search, at the step that failed ("1. Open the ledger").',
    );
    assert.equal(
      advice(await secondRun("ledger", ["specs", "specs", "ledger"], [guide, specs], sourceTools)),
      'Read what a source tells of the step that failed ("1. Open the ledger"), with specs_read_section.',
    );
    assert.equal(
      advice(await secondRun("ledger", ["ledger"], [guide, specs], sourceTools)),
      'Read what a source tells of the step that failed ("1. Open the ledger"), with guide_read_section or specs_read_section.',
    );
  });

  it("asks for no look when no tool could give one", async () => {
    const told = await secondRun("ledger", [], [], []);
    assert.equal(advice(told), undefined);
    assert.match(String(told), /^Run of the file: failed\./);
  });
});

describe("the calls that run a test", () => {
  it("run one after the other, a call that threw leaving the next to run", async () => {
    let calls = 0;
    const runner: TestRunner = {
      run: async (test) => {
        calls += 1;
        if (calls === 1) throw new Error("The runner stopped.");
        return failing.run(test);
      },
    };
    const planned = scenario("ledger", []);
    const proposals = new TestProposals(rules(runner), new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    const content = acted(skeleton(planned, false));
    const [first, second] = await Promise.allSettled([proposals.trialTool().execute({ content }), proposals.trialTool().execute({ content })]);
    assert.deepEqual([first.status, second.status], ["rejected", "fulfilled"]);
    assert.match(String((second as PromiseFulfilledResult<unknown>).value), /^Run of the file: failed\./);
  });
});

describe("the fifth refusal of one reason", () => {
  it("keeps a test whose last run passed as passed, with the code refused", async () => {
    const passing: TestRunner = {
      run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
    };
    const planned = scenario("ledger", []);
    const proposals = new TestProposals(rules(passing), new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    const content = acted(skeleton(planned, false));
    await proposals.trialTool().execute({ content });
    const told = [];
    for (let at = 0; at < 5; at += 1)
      told.push(await proposals.trialTool().execute({ content: `import { test } from "@playwright/test";\n\ntest("open", async () => {});\n// ${at}\n` }));
    assert.match(closing(told[4]), /^Scenario open-ledger was closed by the harness after 5 refusals for TEST-STEPS, with the test of its last run: passed\.$/);
    assert.deepEqual(
      proposals.accepted.map(({ verdict, closedBy, content: kept, classes }) => [verdict, closedBy, kept === withTags(content, planned, ID), classes]),
      [
        [
          "passed",
          "TEST-STEPS",
          true,
          [
            {
              at: NOW,
              class: "passed",
              origin: { by: "harness", check: "TEST-STEPS" },
              reason: "Its last run passed; the scenario was closed by the harness after 5 refusals for TEST-STEPS.",
            },
          ],
        ],
      ],
    );
  });
});

describe("the page at the failure of a run", () => {
  const PROFILE = [
    '- heading "Customer Profile" [level=4]',
    "- list:",
    "  - listitem: Lena Veldane",
    "  - listitem:",
    '    - link "lena@example.com":',
    "      - /url: mailto:lena@example.com",
    '- textbox "Search": Ida Norr',
    "- text: Risk Factor 45",
  ].join("\n");
  const profile: PlannedScenario = {
    ...scenario("shop", []),
    steps: [
      {
        action: "Open the profile of Lena Veldane",
        code: [],
        expects: [{ result: "The profile shows", shows: ["Lena Veldane", "Risk Factor", "Ida Norr"], absent: [], elements: [] }],
      },
    ],
  };
  /** A runner whose every test fails on an assertion of its first step, the runner giving the page at the failure. */
  const notFound = (locator: string) => `Error: expect(locator).toBeVisible() failed\n\nLocator: ${locator}\nError: element(s) not found`;
  const atPage = (page: string, reason = notFound("getByRole('cell', { name: 'Lena Veldane', exact: true })")): TestRunner => ({
    run: async (test) => ({
      startedAt: STARTED,
      tests: [
        {
          id: test.path,
          verdict: "failed",
          reason,
          failedStep: "1. Open the profile of Lena Veldane",
          page,
        },
      ],
    }),
  });
  /** The proposals of a scenario whose list showed the customer in a cell, as its plan says, and the screens they rely on. */
  const proposed = async (runner: TestRunner, submitted = profile) => {
    const screens = new ScreenWatch(
      ["shop"],
      [
        tool("shop_goto"),
        tool("shop_snapshot", { page: '- heading "Ledger"\n- cell "Lena Veldane"\n- text: Risk Factor\n- textbox "Search": Ida Norr', truncated: false }),
        ...["click", "fill", "select_option", "check"].map((action) => tool(`shop_${action}`)),
      ],
    );
    await screens
      .tools()
      .find((tool) => tool.name === "shop_snapshot")!
      .execute({});
    const element = (text: string) => {
      const shown = screens.locatorOf("shop", text, false);
      return shown === undefined ? [] : [{ text, ...shown }];
    };
    const steps = submitted.steps.map((step) => ({ ...step, expects: step.expects.map((expect) => ({ ...expect, elements: expect.shows.flatMap(element) })) }));
    const planned = { ...submitted, steps };
    const proposals = new TestProposals(rules(runner), new Journal(), { scenarios: [planned] });
    proposals.begin({ screens, reads: new SourceWatch([], [], []) });
    const content = acted(skeleton(planned, false));
    const ran = String(await proposals.trialTool().execute({ content }));
    return { proposals, screens, ran };
  };
  const diagnosed = (proposals: TestProposals, cause: string) =>
    proposals.tool().execute({ diagnosis: { cause, evidence: "The profile does not show the customer." } }) as Promise<string | { error: string }>;

  it("tells the elements that held each text the step expects, beside the fields, and those it showed nowhere", async () => {
    const { ran, screens } = await proposed(atPage(PROFILE));
    assert.ok(
      ran.includes(
        [
          'At the failure, the page showed "Lena Veldane" in:',
          "- listitem: Lena Veldane",
          "Assert it on one of these elements.",
          'At the failure, the page showed "Risk Factor" in:',
          "- text: Risk Factor 45",
          "Assert it on one of these elements.",
          'At the failure, the page showed "Ida Norr" nowhere beside the fields.',
          "Failed runs of open-ledger: 1 of 3.",
        ].join("\n"),
      ),
      ran,
    );
    // The page at the failure is one the screens showed: a locator of one of its elements is no unseen one.
    assert.deepEqual(screens.unseen("shop", [{ code: 'getByRole("listitem")', role: "listitem", text: "Lena Veldane" }]), []);
  });

  it("refuses the cause application or plan when the page showed what an assertion that found nothing looked for, and keeps one it did not show", async () => {
    const planned = { ...profile, steps: [{ ...profile.steps[0]!, expects: [{ ...profile.steps[0]!.expects[0]!, shows: ["Lena Veldane", "Risk Factor"] }] }] };
    const { proposals } = await proposed(atPage(PROFILE), planned);
    const refused = (await diagnosed(proposals, "plan")) as { error: string };
    assert.equal(
      refused.error,
      [
        'Refused (PROPOSE-CAUSE): cause "plan" does not fit: at the failure of step "1. Open the profile of Lena Veldane", the assertion found no element, and the page showed what it looked for ("Lena Veldane" in - listitem: Lena Veldane). The application shows it, and the assertion looks for it in another element: point it at that element with run_test, such as await expect(page.getByRole("listitem").filter({ hasText: "Lena Veldane" })).toBeVisible(); Once no run is left, give cause "test".',
        "Nothing else was refused.",
      ].join("\n"),
    );
    const kept = [
      // A text the assertion looked for that the page did not show beside the fields.
      { runner: atPage(PROFILE, notFound("getByText('Ida Norr')")), planned: profile },
      // A matcher of the page, which found no element of it.
      { runner: atPage(PROFILE, "Error: expect(page).toHaveURL(expected) failed\n\nExpected pattern: /profiles/"), planned },
      // A text the step expects gone that the page still showed.
      {
        runner: atPage(PROFILE),
        planned: { ...planned, steps: [{ ...planned.steps[0]!, expects: [{ ...planned.steps[0]!.expects[0]!, absent: ["Risk Factor"] }] }] },
      },
    ];
    for (const { runner, planned: closed } of kept) {
      const { proposals: missed } = await proposed(runner, closed);
      await diagnosed(missed, "application");
      assert.match(closing(await diagnosed(missed, "application")), /^Scenario open-ledger closed: failing \(application\), kept for a person to decide\./);
    }
  });
});

describe("the locators of a test", () => {
  const OPENED = 'await page.goto("/ledger");';
  const HEADING = 'page.getByRole("heading", { name: "Ledger", exact: true })';
  /** A scenario of the shop as a plan keeps it: with the code of its step and the element of its text. */
  const planned: PlannedScenario = {
    ...scenario("shop", []),
    steps: [
      {
        action: "Open the ledger",
        code: [OPENED],
        expects: [{ result: "The ledger shows", shows: ["Ledger"], absent: [], elements: [{ text: "Ledger", locator: HEADING, field: false }] }],
      },
    ],
  };
  const passing: TestRunner = {
    run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
  };
  /** The proposals of a session that looked at no screen yet, as the session of a scenario is when it opens, and its screens. */
  const opened = () => {
    const screens = new ScreenWatch(["shop"], shopTools());
    const proposals = new TestProposals(rules(passing), new Journal(), { scenarios: [planned] });
    const sheet = proposals.sheet!;
    proposals.begin({ screens, reads: new SourceWatch([], [], []) });
    return { proposals, screens, sheet };
  };

  it("are those of the skeleton of its scenario, which the plan gives: a test made of its lines alone runs in a session that saw no screen", async () => {
    const { proposals, sheet } = opened();
    const content = skeleton(planned, false);
    assert.ok(sheet.includes(content));
    assert.ok(content.includes(`    ${OPENED}\n    // Expect 1.1: The ledger shows.\n    await expect(${HEADING}).toBeVisible();`), content);
    assert.match(String(await proposals.trialTool().execute({ content })), /^Run of the file: passed\./);
    // The same element, written another way, is the one of the plan still.
    const { proposals: again } = opened();
    const reworded = content.replace(HEADING, 'page.getByRole("heading", { name: "Ledger" })');
    assert.notEqual(reworded, content);
    assert.match(String(await again.trialTool().execute({ content: reworded })), /^Run of the file: passed\./);
  });

  it("are else ones a screen of the session showed: another is refused until the agent looked", async () => {
    const { proposals, screens } = opened();
    const other = skeleton(planned, false).replace(HEADING, 'page.getByRole("banner").getByText("Ledger")');
    assert.deepEqual(await proposals.trialTool().execute({ content: other }), {
      error:
        'Refused (TEST-LOCATOR): no screen you looked at showed getByText("Ledger"), getByRole("banner").\nCopy a locator as given, or take shop_snapshot at that step.\nNothing else was refused.',
    });
    await screens
      .tools()
      .find((tool) => tool.name === "shop_snapshot")!
      .execute({});
    const heading = skeleton(planned, false).replace(HEADING, 'page.getByRole("heading").getByText("Ledger")');
    assert.match(String(await proposals.trialTool().execute({ content: heading })), /^Run of the file: passed\./);
  });

  it("are read from a text that parses, and none from one that does not", async () => {
    assert.deepEqual(await locatorsOf(skeleton(planned, false)), [
      { code: 'getByRole("heading", { name: "Ledger", exact: true })', role: "heading", text: "Ledger" },
    ]);
    assert.deepEqual(await locatorsOf('test("open", async ({ page }) => { await page.getByRole("heading"'), []);
  });
});

/** A block of the ledger, which opens its entries. */
const ENTRIES = `import { test } from "@playwright/test";

/** Opens the entries of the ledger. */
export function openEntries(page: { goto(url: string): Promise<void> }): Promise<void> {
  return test.step("Open the entries", async () => {
    await page.goto("/ledger");
  });
}
`;
/** The block given with a run that creates it. */
const entries = { application: "ledger", file: "entries.ts", content: ENTRIES, reason: "No block opens the entries." };

describe("the blocks a test creates", () => {
  const passing: TestRunner = {
    run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
  };
  const first = scenario("ledger", []);
  const second = { ...first, id: "close-ledger" };
  const written = `import { openEntries } from "../../../blocks/entries.ts";\n${acted(skeleton(first, false))}`;

  it("are given with the run of the test, read with it by the compiler, kept with it, and told to the next scenario", async () => {
    const own = mkdtempSync(join(tmpdir(), "oqas-created-"));
    const read: unknown[] = [];
    const check: TestCheck = { check: async ({ companions }) => (read.push(companions), []) };
    const proposals = new TestProposals({ ...rules(passing), repositoryRoot: own, check }, new Journal(), { scenarios: [first, second] });
    proposals.begin(BLIND);
    assert.match(String(await proposals.trialTool().execute({ content: written, blocks: [entries] })), /^Run of the file: passed\./);
    assert.deepEqual(read, [[{ path: "apps/ledger/blocks/entries.ts", content: ENTRIES }]]);
    await proposals.tool().execute({});
    assert.deepEqual(proposals.accepted[0]!.createdBlocks, [
      { application: "ledger", name: "openEntries", title: "Open the entries", path: "apps/ledger/blocks/entries.ts", reason: "No block opens the entries." },
    ]);
    assert.match(
      proposals.sheet!,
      /\n- openEntries\(page: \{ goto\(url: string\): Promise<void>; \}\) => Promise<void>, step "Open the entries", from "\.\.\/\.\.\/\.\.\/blocks\/entries\.ts": Opens the entries of the ledger\.\n/,
    );
    await proposals.flushBlocks();
    assert.deepEqual(
      proposals.blocks.map((block) => block.name),
      ["openEntries"],
    );
    rmSync(own, { recursive: true, force: true });
  });

  it("may be changed in a file the test a scenario repairs imports, whose blocks then take the place of theirs", async () => {
    const own = mkdtempSync(join(tmpdir(), "oqas-changed-"));
    mkdirSync(join(own, "apps/ledger/blocks"), { recursive: true });
    writeFileSync(join(own, "apps/ledger/blocks/entries.ts"), ENTRIES);
    const block: Block = {
      application: "ledger",
      name: "openEntries",
      title: "Open the entries",
      signature: "(page: { goto(url: string): Promise<void>; }) => Promise<void>",
      inputs: [],
      path: "apps/ledger/blocks/entries.ts",
      code: ENTRIES,
      usedBy: { tests: [], journeys: [] },
    };
    const repaired = { path: "apps/ledger/tests/ledger/listing/open-ledger.spec.ts", content: withTags(written, first, ID) };
    const proposals = new TestProposals({ ...rules(passing), repositoryRoot: own, blocks: [block], repairs: new Map([[first.id, repaired]]) }, new Journal(), {
      scenarios: [first],
    });
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: repaired.content });
    const renamed = { ...entries, content: ENTRIES.replace('"Open the entries"', '"Open the list of the entries"') };
    assert.match(String(await proposals.trialTool().execute({ content: `${repaired.content}// fixed\n`, blocks: [renamed] })), /^Run of the file: passed\./);
    await proposals.tool().execute({});
    assert.deepEqual(proposals.accepted[0]!.createdBlocks ?? [], []);
    await proposals.flushBlocks();
    assert.deepEqual(
      proposals.blocks.map((known) => known.title),
      ["Open the list of the entries"],
    );
    rmSync(own, { recursive: true, force: true });
  });

  it("are held to what a test is held to: a secret, an import, a file written, an address, a variable", async () => {
    const own = mkdtempSync(join(tmpdir(), "oqas-created-"));
    const secret = { variable: "LEDGER_TOKEN", value: "s3cr3t-token-value" };
    const proposals = new TestProposals(
      { ...rules(passing), repositoryRoot: own, secrets: [secret], addresses: ["https://ledger.example.test"] },
      new Journal(),
      { scenarios: [first] },
    );
    proposals.begin(BLIND);
    const told = (await proposals.trialTool().execute({
      content: written,
      blocks: [
        { ...entries, file: "secret.ts", content: `${ENTRIES}// s3cr3t-token-value\n` },
        {
          ...entries,
          file: "other.ts",
          content: `import "lodash";\n${ENTRIES}const url = "https://ledger.example.test"; await page.pdf({ path: "x" }); process.env.UNKNOWN;\n`,
        },
        { ...entries, file: "broken.ts", content: "export function (" },
      ],
    })) as { error: string };
    const codes = [...told.error.matchAll(/^Refused \(([A-Z-]+)\): (apps\/ledger\/blocks\/[a-z]+\.ts)/gm)].map((match) => `${match[1]} ${match[2]}`);
    assert.deepEqual(codes, [
      "BLOCK-CODE apps/ledger/blocks/secret.ts",
      "BLOCK-CODE apps/ledger/blocks/other.ts",
      "BLOCK-CODE apps/ledger/blocks/other.ts",
      "BLOCK-CODE apps/ledger/blocks/other.ts",
      "BLOCK-CODE apps/ledger/blocks/other.ts",
    ]);
    rmSync(own, { recursive: true, force: true });
  });

  it("are refused with the test, which does not run", async () => {
    let ran = false;
    const proposals = new TestProposals({ ...rules({ run: async (test) => ((ran = true), passing.run(test)) }), repositoryRoot: root }, new Journal(), {
      scenarios: [first],
    });
    proposals.begin(BLIND);
    const told = (await proposals.trialTool().execute({ content: written, blocks: [{ ...entries, application: "shop" }] })) as { error: string };
    assert.match(told.error, /^Refused \(BLOCK-PLACE\): the block file entries\.ts is for shop, which the scenario does not act on\./m);
    assert.equal(ran, false);
  });
});

describe("the session of a scenario", () => {
  const passing: TestRunner = {
    run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
  };
  const first = scenario("ledger", []);
  const second = { ...first, id: "close-ledger" };
  const CLOSED = {
    error: "Refused (SCENARIO-CLOSED): the scenario of this session is closed. Answer with one sentence; call no more tools.\nNothing else was refused.",
  };
  const written = acted(skeleton(first, false));

  // The plan gives the code of the step: nothing of the skeleton is left to the agent.
  const whole: PlannedScenario = { ...first, steps: [{ ...first.steps[0]!, code: ['await page.goto("/ledger");'] }] };

  it("starts from the run the harness made of its skeleton, which the agent closes its scenario with, and from the next call alone for a skeleton the harness does not submit", async () => {
    const ran: string[] = [];
    const runner: TestRunner = { run: async (test) => (ran.push(test.content), passing.run(test)) };
    const journal = new Journal();
    const proposals = new TestProposals(rules(runner), journal, { scenarios: [whole] });
    proposals.begin(BLIND);
    await proposals.runSkeleton();
    assert.deepEqual(ran, [withTags(skeleton(whole, false), whole, ID)]);
    assert.ok(
      proposals.sheet!.endsWith(
        [
          "});",
          "",
          "The harness already called run_test with this skeleton, unchanged, before you were called: that call counts as yours. Call run_test again, with the whole file, only once you changed the file; propose_test closes the scenario with the file that ran last. What run_test answered:",
          "Run of the file: passed.",
          "- apps/ledger/tests/ledger/listing/open-ledger.spec.ts: passed.",
          "Next: call propose_test.",
        ].join("\n"),
      ),
      proposals.sheet,
    );
    assert.deepEqual(
      journal.entries().map((entry) => entry.message),
      [
        "The scenario open-ledger was opened; its test is apps/ledger/tests/ledger/listing/open-ledger.spec.ts.",
        "The harness submitted the skeleton of the test of open-ledger to run_test, unchanged, before its agent was called.",
        "The test apps/ledger/tests/ledger/listing/open-ledger.spec.ts was run: passed.",
      ],
    );
    // The agent sends nothing again: the scenario is closed with the text that ran.
    assert.equal(closing(await proposals.tool().execute({})), "Scenario open-ledger closed: passed.");
    assert.deepEqual([proposals.accepted[0]!.content, proposals.accepted[0]!.runs], [ran[0], [{ verdict: "passed" }]]);
    // A skeleton that leaves a step to the agent, one of a journey, which calls no block yet, one that writes a value its scenario invents,
    // which the agent may have to make unique to the run, and the test a scenario repairs are not submitted.
    const repaired = { path: "apps/ledger/tests/ledger/listing/open-ledger.spec.ts", content: skeleton(whole, false) };
    for (const [planned, more] of [
      [first, {}],
      [{ ...whole, level: "cross-application" }, { journeysDir: "journeys" }],
      [{ ...whole, effect: "write", data: [{ value: "ada@example.org", from: "made-up" }] }, {}],
      [whole, { repairs: new Map([[whole.id, repaired]]) }],
    ] as const) {
      const quiet = new Journal();
      const unsubmitted = new TestProposals({ ...rules(runner), ...more }, quiet, { scenarios: [planned] });
      unsubmitted.begin(BLIND);
      await unsubmitted.runSkeleton();
      assert.match(unsubmitted.sheet!, /\nNext: [^\n]*$/);
      assert.doesNotMatch(unsubmitted.sheet!, /The harness already called/);
      assert.equal(quiet.entries().length, 1);
    }
    assert.equal(ran.length, 1);
  });

  it("starts from the next call alone when the call the harness made with its skeleton threw, which the journal says", async () => {
    const stopped: TestRunner = {
      run: async () => {
        throw new Error("The runner stopped.");
      },
    };
    const journal = new Journal();
    const proposals = new TestProposals(rules(stopped), journal, { scenarios: [whole] });
    proposals.begin(BLIND);
    await proposals.runSkeleton();
    assert.match(proposals.sheet!, /\nNext: check the skeleton of open-ledger against its steps[^\n]*$/);
    assert.doesNotMatch(proposals.sheet!, /The harness already called/);
    assert.deepEqual(
      journal
        .entries()
        .slice(1)
        .map((entry) => `${entry.level}: ${entry.message}`),
      [
        "info: The harness submitted the skeleton of the test of open-ledger to run_test, unchanged, before its agent was called.",
        "error: The call the harness made with the skeleton of the test of open-ledger failed, and its agent submits it: The runner stopped.",
      ],
    );
  });

  it("is the only one that may run and close its scenario: before it begins, and once the scenario is closed, every call is refused", async () => {
    const journal = new Journal();
    const proposals = new TestProposals(rules(passing), journal, { scenarios: [first, second] });
    assert.deepEqual([proposals.writing, proposals.reminder()], [false, undefined]);
    assert.deepEqual([await proposals.trialTool().execute({ content: written }), await proposals.tool().execute({})], [CLOSED, CLOSED]);
    assert.match(proposals.sheet!, /^Scenario 1 of 2: open-ledger /);
    proposals.begin(BLIND);
    assert.equal(proposals.writing, true);
    await proposals.trialTool().execute({ content: written });
    // The agent is told its session is over, not the sheet of the next scenario.
    assert.equal(closing(await proposals.tool().execute({})), "Scenario open-ledger closed: passed.");
    assert.deepEqual([proposals.writing, proposals.reminder(), await proposals.trialTool().execute({ content: written })], [false, undefined, CLOSED]);
    assert.match(proposals.sheet!, /^Scenario 2 of 2: close-ledger /);
    assert.deepEqual(proposals.accepted[0]!.classes, [
      { at: NOW, class: "passed", origin: { by: "harness", check: "run_test" }, reason: "Its last run passed." },
    ]);
    assert.deepEqual(
      journal.entries().map((entry) => entry.message),
      [
        "The scenario open-ledger was opened; its test is apps/ledger/tests/ledger/listing/open-ledger.spec.ts.",
        "The test apps/ledger/tests/ledger/listing/open-ledger.spec.ts was run: passed.",
        "The scenario open-ledger was closed: passed; its test is apps/ledger/tests/ledger/listing/open-ledger.spec.ts.",
      ],
    );
  });

  it("asks once about a test that runs what the test of another scenario runs, keeps it as a duplicate when the agent closes it as it is, and as passed once it runs something of its own", async () => {
    const journal = new Journal();
    const third = { ...first, id: "audit-ledger" };
    const proposals = new TestProposals(rules(passing), journal, { scenarios: [first, second, third] });
    const kept = "apps/ledger/tests/ledger/listing/open-ledger.spec.ts";
    const warning = (id: string) =>
      `Warning (TEST-DUPLICATE): the test of scenario ${id} runs the same actions and the same assertions as ${kept}, the test of another scenario. Is it still the test of its sheet? Check it against the steps and the expected texts of the sheet, put back what was taken out of it, and run it again with run_test. If the sheet gives this very test, call propose_test again as it is: it is then kept as a duplicate of ${kept}.`;
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: written });
    await proposals.tool().execute({});
    // Another title, a comment and another layout change nothing of what a test runs.
    proposals.begin(BLIND);
    await proposals
      .trialTool()
      .execute({ content: `// The same, under another name.\n${written.replace('test("Open the ledger"', "test('Close the ledger'")}\n` });
    assert.equal(await proposals.tool().execute({}), warning("close-ledger"));
    assert.equal(proposals.writing, true);
    assert.equal(closing(await proposals.tool().execute({})), `Scenario close-ledger closed: kept as a duplicate of ${kept}, and left out of the tests run.`);
    const { verdict, classes, duplicates } = proposals.accepted[1]!;
    assert.deepEqual(
      [verdict, duplicates, classes],
      [
        "passed",
        kept,
        [
          {
            at: NOW,
            class: "duplicate",
            origin: { by: "harness", check: "TEST-DUPLICATE" },
            reason: `It runs the same actions and the same assertions as ${kept}; the agent that wrote it kept it so once warned.`,
          },
        ],
      ],
    );
    // Once warned, the agent puts back what its test alone does: it is a test of its own, compared with those that stand only.
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: written });
    assert.equal(await proposals.tool().execute({}), warning("audit-ledger"));
    await proposals.trialTool().execute({ content: written.replace('await page.goto("/ledger");', 'await page.goto("/ledger");\n    await page.reload();') });
    assert.equal(closing(await proposals.tool().execute({})), "Scenario audit-ledger closed: passed.");
    assert.deepEqual(
      proposals.accepted.map((test) => [test.classes.at(-1)!.class, test.duplicates]),
      [
        ["passed", undefined],
        ["duplicate", kept],
        ["passed", undefined],
      ],
    );
    assert.ok(
      journal
        .entries()
        .some(
          (entry) => entry.message === `The harness warned the agent that the test of close-ledger runs the same actions and the same assertions as ${kept}.`,
        ),
    );
  });

  it("starts from the first scenario of the plan, and has no sheet once all are closed", () => {
    const proposals = new TestProposals(rules(passing), new Journal(), { scenarios: [first] });
    assert.match(proposals.sheet!, /^Scenario 1 of 1: /);
    proposals.begin(BLIND);
    proposals.giveUp("SESSION-END");
    assert.equal(proposals.sheet, undefined);
  });

  it("classes a test kept failing by who is at fault, as the agent diagnosed it", async () => {
    const proposals = new TestProposals(rules(failing), new Journal(), { scenarios: [first] });
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: written });
    const blamed = () => proposals.tool().execute({ diagnosis: { cause: "application", evidence: "The ledger does not open." } });
    // With runs left, a failure held to be that of the application is confirmed once: the plan was accepted on what the application showed.
    const asked = (await blamed()) as { error: string };
    assert.match(
      asked.error,
      /^Refused \(PROPOSE-CONFIRM\): the run failed[^]*compare the test with the plan[^]*repair the test with run_test \(failed runs: 1 of \d\)[^]*call propose_test again with the same diagnosis: that confirms it\./,
    );
    assert.equal(proposals.accepted.length, 0);
    await blamed();
    assert.deepEqual(
      proposals.accepted.map(({ verdict, classes }) => [verdict, classes]),
      [["failed", [{ at: NOW, class: "failing-application", origin: { by: "agent", role: "writer" }, reason: "The ledger does not open." }]]],
    );
  });
});

describe("a scenario whose session ends before it is closed", () => {
  const passing: TestRunner = {
    run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
  };
  const planned = scenario("ledger", []);
  const written = acted(skeleton(planned, false));
  const given = (runner: TestRunner) => {
    const journal = new Journal();
    const proposals = new TestProposals(rules(runner), journal, { scenarios: [planned] });
    proposals.begin(BLIND);
    return { proposals, journal };
  };

  it("keeps the skeleton as an unfinished test when nothing was submitted", () => {
    const { proposals, journal } = given(passing);
    proposals.giveUp("SESSION-END");
    assert.deepEqual(proposals.accepted, [
      {
        path: "apps/ledger/tests/ledger/listing/open-ledger.spec.ts",
        scenario: "open-ledger",
        verdict: "not_run",
        classes: [
          {
            at: NOW,
            class: "unfinished",
            origin: { by: "harness", check: "SESSION-END" },
            reason: "Its session ended before the scenario was closed. Tried: no run; no refusal.",
          },
        ],
        runs: [],
        closedBy: "SESSION-END",
        content: withTags(skeleton(planned, false), planned, ID),
        references: [],
      },
    ]);
    assert.deepEqual([proposals.writing, proposals.sheet], [false, undefined]);
    assert.equal(
      journal.entries().at(-1)!.message,
      "The scenario open-ledger was closed by the harness (SESSION-END): its test is kept as unfinished: apps/ledger/tests/ledger/listing/open-ledger.spec.ts.",
    );
  });

  it("keeps the text of its last run, never one the gates refused after it, with its verdict and what was tried", async () => {
    const { proposals } = given(failing);
    await proposals.trialTool().execute({ content: written });
    await proposals.trialTool().execute({ content: `import { test } from "@playwright/test";\n\ntest("open", async () => {});\n` });
    await proposals.trialTool().execute({ content: "test(" });
    proposals.giveUp("SESSION-END");
    const [kept] = proposals.accepted;
    assert.deepEqual(
      [kept!.content, kept!.verdict, kept!.classes[0]!.class, kept!.classes[0]!.reason],
      [
        withTags(written, planned, ID),
        "failed",
        "unfinished",
        'Its session ended before the scenario was closed. Tried: 1 run (failed on assertion at "1. Open the ledger"); refusals: TEST-STEPS ×1, TEST-VALUE ×1, TEST-SYNTAX ×1.',
      ],
    );
    // The text that ran last, kept unfinished, has the verdict of its run.
    const { proposals: ran } = given(failing);
    await ran.trialTool().execute({ content: written });
    ran.giveUp("SESSION-END");
    assert.deepEqual(
      [ran.accepted[0]!.content, ran.accepted[0]!.verdict, ran.accepted[0]!.runs],
      [withTags(written, planned, ID), "failed", [{ verdict: "failed", errorClass: "assertion", failedStep: "1. Open the ledger" }]],
    );
  });

  it("keeps a test whose last run passed as passed: the agent only left it open", async () => {
    const { proposals, journal } = given(passing);
    await proposals.trialTool().execute({ content: written });
    proposals.giveUp("SESSION-END");
    assert.deepEqual(
      proposals.accepted.map(({ verdict, closedBy, classes }) => [verdict, closedBy, classes]),
      [
        [
          "passed",
          "SESSION-END",
          [
            {
              at: NOW,
              class: "passed",
              origin: { by: "harness", check: "SESSION-END" },
              reason: "Its last run passed; its session ended before the agent closed the scenario.",
            },
          ],
        ],
      ],
    );
    assert.equal(
      journal.entries().at(-1)!.message,
      "The scenario open-ledger was closed by the harness (SESSION-END): passed; its test is apps/ledger/tests/ledger/listing/open-ledger.spec.ts.",
    );
  });

  it("keeps as unfinished the test of a scenario the fifth refusal closes before any run gave a verdict", async () => {
    const { proposals } = given(passing);
    const told = [];
    for (let at = 0; at < 5; at += 1)
      told.push(await proposals.trialTool().execute({ content: `import { test } from "@playwright/test";\n\ntest("open", async () => {});\n// ${at}\n` }));
    assert.equal(closing(told[4]), "Scenario open-ledger was closed by the harness after 5 refusals for TEST-STEPS; its test is kept as unfinished.");
    const [kept] = proposals.accepted;
    assert.deepEqual(
      [kept!.verdict, kept!.closedBy, kept!.classes[0]!.origin, kept!.classes[0]!.reason, kept!.content],
      [
        "not_run",
        "TEST-STEPS",
        { by: "harness", check: "TEST-STEPS" },
        "The harness closed the scenario after 5 refusals for TEST-STEPS. Tried: no run; refusals: TEST-STEPS ×5, TEST-VALUE ×5.",
        // No text the gates refused reaches the repository: the skeleton is kept.
        withTags(skeleton(planned, false), planned, ID),
      ],
    );
  });
});

describe("a test that writes data, run again once it passed", () => {
  const writing = { ...scenario("ledger", []), effect: "write" as const };
  const written = acted(skeleton(writing, false));
  /** A runner whose runs end as given, in order, the last one for every run after. */
  const runner = (...verdicts: ("passed" | "failed" | "error")[]) => {
    const runs: string[] = [];
    const run: TestRunner["run"] = async (test) => {
      const verdict = verdicts[Math.min(runs.length, verdicts.length - 1)]!;
      runs.push(verdict);
      if (verdict === "error") return { startedAt: STARTED, tests: [], error: "The browser did not start." };
      return {
        startedAt: STARTED,
        tests: [{ id: test.path, verdict, reason: verdict === "passed" ? "Every attempt passed." : "Error: expect(locator).toBeVisible() failed" }],
      };
    };
    return { runs, runner: { run } };
  };
  const tried = async (planned: PlannedScenario, ...verdicts: ("passed" | "failed" | "error")[]) => {
    const { runs, runner: given } = runner(...verdicts);
    const journal = new Journal();
    const proposals = new TestProposals(rules(given), journal, { scenarios: [planned] });
    proposals.begin(BLIND);
    const told = String(await proposals.trialTool().execute({ content: acted(skeleton(planned, false)) }));
    return { runs, told, journal: journal.entries().map((entry) => entry.message) };
  };

  it("passes when both runs pass, and is run once when it only reads or did not pass", async () => {
    const twice = await tried(writing, "passed");
    assert.deepEqual([twice.runs, twice.told.startsWith("Run of the file: passed.")], [["passed", "passed"], true]);
    assert.deepEqual((await tried(scenario("ledger", []), "passed")).runs, ["passed"]);
    assert.deepEqual((await tried(writing, "failed")).runs, ["failed"]);
    assert.ok(written.includes('"@data-write"'));
  });

  it("fails, and says why, when the run right after the one that passed fails or cannot run", async () => {
    const replayed = await tried(writing, "passed", "failed");
    assert.deepEqual(replayed.runs, ["passed", "failed"]);
    assert.match(
      replayed.told,
      /^The test passed, then failed when it was run again right after: it relies on data its own run changed\. Enter data of its own, such as a made-up value no other run uses, or add a last step that puts back what the test changed, then call run_test\.\nRun of the file: failed\./,
    );
    assert.ok(
      replayed.journal.includes("The test apps/ledger/tests/ledger/listing/open-ledger.spec.ts writes data, and failed when it was run again after it passed."),
    );
    const broken = await tried(writing, "passed", "error");
    assert.match(
      broken.told,
      /^The test passed, then failed when it was run again right after: [^]*\nRun of the file: it could not run: The browser did not start\./,
    );
  });

  it("runs a visual test once, its trial having run it against the references it made, and tells the agent to find and mask what changed when the screen then differed", async () => {
    const ledger = scenario("ledger", []);
    const visual = { ...ledger, kind: "visual" as const, steps: [{ ...ledger.steps[0]!, screenshot: { tolerance: 0.01 } }] };
    assert.deepEqual((await tried(visual, "passed")).runs, ["passed"]);
    const DIFFERS = "Error: expect(page).toHaveScreenshot(expected) failed\n\n  512 pixels (ratio 0.02 of all image pixels) are different.";
    const references = [{ path: "apps/ledger/tests/open-ledger.spec.ts-snapshots/open-ledger-1.png", content: new Uint8Array([1]) }];
    /** What the agent is told, and the journal, of a visual test whose trial failed for the given reason, with the references it made if any. */
    const failing = async (planned: PlannedScenario, reason: string, made?: typeof references) => {
      const journal = new Journal();
      const run: TestRunner["run"] = async (test) => ({
        startedAt: STARTED,
        tests: [{ id: test.path, verdict: "failed", reason }],
        ...(made === undefined ? {} : { references: made }),
      });
      const proposals = new TestProposals(rules({ run }), journal, { scenarios: [planned] });
      proposals.begin(BLIND);
      const told = String(await proposals.trialTool().execute({ content: acted(skeleton(planned, false)) }));
      return { told, journal: journal.entries().map((entry) => entry.message) };
    };
    const MASK =
      /^The run made the reference of the screen, then the screen differed from it when the test was run again right after: something on it changes from one run to the next\. Look at the page at that step, find the zone that changes, and add it to mask with a locator of a snapshot, as precise as can be — the element, not the whole table or page — then call run_test\. Never raise the tolerance\.\nRun of the file: failed\./;
    const NOTED =
      "The test apps/ledger/tests/ledger/listing/open-ledger.spec.ts compares a screen, which differed from the reference its run had just made of it.";
    const differing = await failing(visual, DIFFERS, references);
    assert.match(differing.told, MASK);
    assert.ok(differing.journal.includes(NOTED), differing.journal.join("\n"));
    // A failure that is no difference of the screen, references the repository already had, or a test that compares no screen: nothing is said of a mask.
    for (const other of [
      await failing(visual, "Error: expect(locator).toBeVisible() failed", references),
      await failing(visual, DIFFERS),
      await failing(visual, DIFFERS, []),
      await failing(ledger, DIFFERS, references),
    ]) {
      assert.match(other.told, /^Run of the file: failed\./);
      assert.equal(other.journal.includes(NOTED), false);
    }
  });
});

describe("a scenario the agent that writes it gives up", () => {
  const planned = scenario("ledger", []);
  const given = (runner: TestRunner, secrets: ProposalRules["secrets"] = [], check?: TestCheck) => {
    const journal = new Journal();
    const proposals = new TestProposals({ ...rules(runner), secrets, ...(check === undefined ? {} : { check }) }, journal, { scenarios: [planned] });
    proposals.begin(BLIND);
    const giveUp = (reason: string) => proposals.tool().execute({ unfeasible: { reason } }) as Promise<string | { error: string }>;
    return { proposals, journal, giveUp, run: () => proposals.trialTool().execute({ content: acted(skeleton(planned, false)) }) };
  };
  const passing: TestRunner = { run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }) };
  const REASON = "The ledger offers no way to open an entry.";

  it("is asked once to confirm, then kept without a test, with the reason the agent gave", async () => {
    const { proposals, journal, giveUp, run } = given(failing);
    await run();
    assert.match(
      (await giveUp(REASON)) as string,
      /^Warning \(PROPOSE-UNFEASIBLE\): giving up leaves scenario open-ledger without a test\. If a repair is possible [^]* call propose_test again the same way: that confirms it\.$/,
    );
    assert.equal(proposals.accepted.length, 0);
    assert.match(closing(await giveUp(REASON)), /^Scenario open-ledger closed without a test: no test can do what it asks, as you said\./);
    assert.deepEqual(
      proposals.accepted.map(({ verdict, classes, closedBy }) => [verdict, classes, closedBy]),
      [["failed", [{ at: NOW, class: "unfeasible", origin: { by: "agent", role: "writer" }, reason: REASON }], "PROPOSE-UNFEASIBLE"]],
    );
    assert.ok(journal.entries().some((entry) => entry.message === `The scenario open-ledger was given up by the agent that writes it: ${REASON}`));
    // Once its scenario is closed, the session has nothing left to give up.
    assert.ok("error" in ((await giveUp(REASON)) as object));
  });

  it("keeps the text of its last run, not a later one the compiler refused", async () => {
    // A filter option the types of Playwright do not have: a run would ignore it, the compiler refuses it.
    const check: TestCheck = {
      check: async ({ content }) =>
        content.includes("hasValue") ? [{ kind: "compiler", code: "TS2353", line: 1, column: 1, message: "'hasValue' does not exist." }] : [],
    };
    const { proposals, giveUp, run } = given(failing, [], check);
    await run();
    const refused = await proposals.trialTool().execute({ content: `${acted(skeleton(planned, false))}// filter({ hasValue: "1" })\n` });
    assert.match((refused as { error: string }).error, /^Refused \(TEST-CHECK\): .*compiler TS2353/);
    await giveUp(REASON);
    await giveUp(REASON);
    assert.deepEqual(
      proposals.accepted.map(({ verdict, content }) => [verdict, content]),
      [["failed", withTags(acted(skeleton(planned, false)), planned, ID)]],
    );
  });

  it("is given up before any run as well, its skeleton kept as the text it had", async () => {
    const { proposals, giveUp } = given(failing);
    await giveUp(REASON);
    await giveUp(REASON);
    assert.deepEqual(
      proposals.accepted.map(({ verdict, content }) => [verdict, content]),
      [["not_run", withTags(skeleton(planned, false), planned, ID)]],
    );
  });

  it("is not given up once its test passed, nor with a reason that holds a secret", async () => {
    const done = given(passing);
    await done.run();
    assert.deepEqual(await done.giveUp(REASON), {
      error:
        "Refused (PROPOSE-UNFEASIBLE): the test of scenario open-ledger passed. Close it with propose_test, without unfeasible.\nNothing else was refused.",
    });
    const leaky = given(failing, [{ variable: "LEDGER_DB_URL", value: "postgresql://u:p@h/ledger" }]);
    const refused = (await leaky.giveUp("It reads postgresql://u:p@h/ledger.")) as { error: string };
    assert.match(refused.error, /^Refused \(PROPOSE-SECRET\): the reason holds the value of LEDGER_DB_URL\. Leave it out\./);
  });
});

/** What a warning of a reviewer ends with: what the agent may change for a finding, what it never does, and the way out. */
const REPAIRED =
  "A finding is repaired in three ways only: add an assertion on what the application answered in this run, wrap the steps that restore the data in try and finally, or replace an identifier written in the test by the value an earlier call of the same test returned. Never move the comparison of a screen, rename a step, an attachment or a variable, or delete a line of the skeleton. Where a finding is right and repaired so, change the test and run it again with run_test. Otherwise call propose_test again with the test unchanged: it is kept, with these findings, for a person to decide.";

describe("a test that passed, read against its scenario by the coherence reviewer", () => {
  const planned = scenario("ledger", []);
  const passing: TestRunner = { run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }) };
  const FOUND = [{ where: "step 1", what: "No assertion verifies that the ledger opens." }];
  /** A design of one scenario whose reviewer answers as given, in order, the last answer for every review after. */
  const reviewedBy = (...answers: (readonly CoherenceFinding[] | Error)[]) => {
    const asked: string[] = [];
    const journal = new Journal();
    const coherence: CoherenceJudge = {
      judge: async (_scenario, test) => {
        const answer = answers[Math.min(asked.length, answers.length - 1)]!;
        asked.push(test);
        if (answer instanceof Error) throw answer;
        return answer;
      },
    };
    const proposals = new TestProposals({ ...rules(passing), coherence }, journal, { scenarios: [planned] });
    proposals.begin(BLIND);
    const run = (mark = "") => proposals.trialTool().execute({ content: `${acted(skeleton(planned, false))}${mark}` });
    const propose = () => proposals.tool().execute({}) as Promise<string | { error: string }>;
    return { proposals, asked, journal, run, propose };
  };

  it("is kept at once, with its review, when the reviewer finds nothing", async () => {
    const { proposals, asked, run, propose } = reviewedBy([]);
    await run();
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.deepEqual([asked.length, proposals.accepted[0]!.review], [1, { at: NOW, findings: [] }]);
  });

  it("is told once what the reviewer found, then kept with those findings when the agent proposes it again as it is", async () => {
    const { proposals, asked, journal, run, propose } = reviewedBy(FOUND);
    await run();
    assert.equal(
      await propose(),
      [
        "Warning (TEST-COHERENCE): another agent read the test of scenario open-ledger against its sheet, and says it does not do or verify all of it:",
        "- step 1: No assertion verifies that the ledger opens.",
        `Check each against the sheet. ${REPAIRED}`,
      ].join("\n"),
    );
    assert.equal(proposals.accepted.length, 0);
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    // The same text is not reviewed again; its test stays passed, the findings kept with it.
    assert.deepEqual([asked.length, proposals.accepted[0]!.classes.at(-1)!.class, proposals.accepted[0]!.review], [1, "passed", { at: NOW, findings: FOUND }]);
    assert.ok(
      journal
        .entries()
        .some(
          (entry) => entry.message === "The coherence reviewer found fault with the test of open-ledger: step 1: No assertion verifies that the ledger opens.",
        ),
    );
  });

  it("is reviewed again once its text changed, and kept with what the reviewer then says, without another warning", async () => {
    const { proposals, asked, run, propose } = reviewedBy(FOUND, FOUND);
    await run();
    await propose();
    await run("// repaired\n");
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.deepEqual([asked.length, proposals.accepted[0]!.review!.findings], [2, FOUND]);
  });

  it("is kept without a review when the reviewer fails, and the journal says so", async () => {
    const { proposals, journal, run, propose } = reviewedBy(new Error("the review ended without a report."));
    await run();
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.equal(proposals.accepted[0]!.review, undefined);
    assert.ok(
      journal
        .entries()
        .some(
          (entry) =>
            entry.message === "The review of the test of open-ledger for coherence failed, and the test goes on without it: the review ended without a report.",
        ),
    );
  });
});

describe("a test that passed, its code read by the reviewer of its quality", () => {
  const planned = scenario("ledger", []);
  const passing: TestRunner = { run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }) };
  const HIDDEN = { where: "line 7", what: "A try and catch hides the failure: remove it.", rule: "PW-KEEP-01", concerns: "test" } as const;
  const DATED = { where: "step 1", what: "The date asserted changes every day.", concerns: "plan" } as const;
  const UNUSED = { where: "line 2", what: "The import of expect is not used: remove it.", concerns: "test" } as const;
  const given = (quality: QualityJudge, coherence?: CoherenceJudge) => {
    const journal = new Journal();
    const proposals = new TestProposals({ ...rules(passing), quality, ...(coherence === undefined ? {} : { coherence }) }, journal, { scenarios: [planned] });
    proposals.begin(BLIND);
    const run = () => proposals.trialTool().execute({ content: acted(skeleton(planned, false)) });
    return { proposals, journal, run, propose: () => proposals.tool().execute({}) as Promise<string | { error: string }> };
  };

  it("is told once what it can repair, with the rule broken, and kept with every finding, those of its plan included", async () => {
    let asked = 0;
    const { proposals, journal, run, propose } = given({ judge: async () => ((asked += 1), [HIDDEN, DATED, UNUSED]) });
    await run();
    assert.equal(
      await propose(),
      [
        "Warning (TEST-QUALITY): another agent read the code of the test of scenario open-ledger, and found:",
        "- line 7 (PW-KEEP-01): A try and catch hides the failure: remove it.",
        "- line 2: The import of expect is not used: remove it.",
        REPAIRED,
      ].join("\n"),
    );
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.deepEqual([asked, proposals.accepted[0]!.quality], [1, { at: NOW, findings: [HIDDEN, DATED, UNUSED] }]);
    assert.ok(
      journal
        .entries()
        .some(
          (entry) =>
            entry.message ===
            "The code reviewer found fault with the test of open-ledger: line 7 (PW-KEEP-01): A try and catch hides the failure: remove it. line 2: The import of expect is not used: remove it.",
        ),
    );
  });

  it("is kept at once when all that was found concerns its plan, which a person will read", async () => {
    const { proposals, run, propose } = given({ judge: async () => [DATED] });
    await run();
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.deepEqual(proposals.accepted[0]!.quality!.findings, [DATED]);
  });

  it("is told in one warning what both reviewers found", async () => {
    const coherence: CoherenceJudge = { judge: async () => [{ where: "step 1", what: "No assertion verifies that the ledger opens." }] };
    const { run, propose } = given({ judge: async () => [UNUSED] }, coherence);
    await run();
    assert.equal(
      await propose(),
      [
        "Warning (TEST-COHERENCE): another agent read the test of scenario open-ledger against its sheet, and says it does not do or verify all of it:",
        "- step 1: No assertion verifies that the ledger opens.",
        "Warning (TEST-QUALITY): another agent read the code of the test of scenario open-ledger, and found:",
        "- line 2: The import of expect is not used: remove it.",
        `Check each against the sheet. ${REPAIRED}`,
      ].join("\n"),
    );
  });

  it("is kept without a review of its code when the reviewer fails, and the journal says so", async () => {
    const { proposals, journal, run, propose } = given({
      judge: async () => {
        throw new Error("the review reached its iterations limit.");
      },
    });
    await run();
    assert.match(closing(await propose()), /^Scenario open-ledger closed: passed\./);
    assert.equal(proposals.accepted[0]!.quality, undefined);
    assert.ok(
      journal
        .entries()
        .some(
          (entry) =>
            entry.message ===
            "The review of the code of the test of open-ledger failed, and the test goes on without it: the review reached its iterations limit.",
        ),
    );
  });
});

describe("the file of the test of a scenario", () => {
  /** The file each test of a scenario is run from, with the rules given. */
  const ranFrom = async (level: PlannedScenario["level"], journeysDir?: string) => {
    const planned = { ...scenario("ledger", []), level };
    const paths: string[] = [];
    const runner: TestRunner = { run: async (test) => (paths.push(test.path), failing.run(test)) };
    const own = mkdtempSync(join(tmpdir(), "oqas-journey-"));
    const proposals = new TestProposals({ ...rules(runner), repositoryRoot: own, ...(journeysDir === undefined ? {} : { journeysDir }) }, new Journal(), {
      scenarios: [planned],
    });
    proposals.begin(BLIND);
    // A journey calls a block, which it gives with its run.
    const journey = journeysDir !== undefined && level !== "functional";
    const content = journey
      ? `import { openEntries } from "../../../../apps/ledger/blocks/entries.ts";\n${acted(skeleton(planned, false))}`
      : acted(skeleton(planned, false));
    await proposals.trialTool().execute({ content, ...(journey ? { blocks: [entries] } : {}) });
    return paths;
  };

  it("is in the folder of the journeys, under the application it starts in, for a journey across applications", async () => {
    assert.deepEqual(await ranFrom("cross-application", "journeys"), ["journeys/ledger/ledger/listing/open-ledger.spec.ts"]);
    assert.deepEqual(await ranFrom("end-to-end", "journeys"), ["journeys/ledger/ledger/listing/open-ledger.spec.ts"]);
    // Any other test is in the folder of the tests of its application.
    assert.deepEqual(await ranFrom("functional", "journeys"), ["apps/ledger/tests/ledger/listing/open-ledger.spec.ts"]);
    // A journey of APIs stays with the tests of the API it starts in, which their project calls with its headers.
    const api = { ...scenario("ledger", []), level: "cross-application" as const, kind: "api" as const };
    const proposals = new TestProposals({ ...rules(failing), journeysDir: "journeys" }, new Journal(), { scenarios: [api] });
    proposals.begin(BLIND);
    assert.match(String(proposals.sheet), /apps\/ledger\/tests\/api\/ledger\/listing\/open-ledger\.spec\.ts/);
  });

  it("is refused for a journey that calls no block, which is told to make each business action a block", async () => {
    const planned = { ...scenario("ledger", []), level: "cross-application" as const };
    const paths: string[] = [];
    const runner: TestRunner = { run: async (test) => (paths.push(test.path), failing.run(test)) };
    const proposals = new TestProposals(
      { ...rules(runner), repositoryRoot: mkdtempSync(join(tmpdir(), "oqas-journey-")), journeysDir: "journeys" },
      new Journal(),
      {
        scenarios: [planned],
      },
    );
    proposals.begin(BLIND);
    const told = (await proposals.trialTool().execute({ content: acted(skeleton(planned, false)) })) as { error: string };
    assert.match(told.error, /^Refused \(JOURNEY-BLOCKS\): a journey across applications is written with blocks, and this one calls none\./);
    assert.deepEqual(paths, []);
  });

  it("is with the tests of its application, for a journey, where no project runs the folder of the journeys", async () => {
    assert.deepEqual(await ranFrom("cross-application"), ["apps/ledger/tests/ledger/listing/open-ledger.spec.ts"]);
  });
});

describe("the cleanup of a test that writes", () => {
  const passing: TestRunner = {
    run: async (test) => ({ startedAt: STARTED, tests: [{ id: test.path, verdict: "passed", reason: "Every attempt passed." }] }),
  };
  const trial: CleanupTrial = {
    statements: [{ sql: "DELETE FROM ledger WHERE note = 'Oqas'", kind: "delete", table: "public.ledger", rows: 1, shown: [] }],
    effects: [{ table: "public.ledger", inserted: 0, updated: 0, deleted: 1 }],
  };

  /** The ledger, whose test added a row after the first reading of its activity. */
  const ledger = () => {
    let read = 0;
    const database = {
      activity: async () => ((read += 1), new Map([["public.ledger", { inserted: read === 1 ? 2 : 3, updated: 0, deleted: 0 }]])),
      trial: async () => trial,
    };
    return { database, reads: () => read };
  };
  const SQL = trial.statements[0]!.sql;

  it("is read for before the first run, kept once a trial undid what the test wrote, then run by the test at its end", async () => {
    const planned = { ...scenario("ledger", []), effect: "write" as const };
    const { database, reads } = ledger();
    const cleanups = new CleanupTrials(new Map([["ledger-db", { database, variable: "LEDGER_DB_URL" }]]), new Journal(), () => new Date(NOW));
    const installed: (readonly string[])[] = [];
    const own = mkdtempSync(join(tmpdir(), "oqas-cleanup-"));
    writeFileSync(join(own, "package.json"), "{}\n");
    const postScript = new CleanupPostScript(own, new WrittenFiles(own), async (packages) => void installed.push(packages));
    const proposals = new TestProposals({ ...rules(passing), repositoryRoot: own, cleanups, postScript }, new Journal(), { scenarios: [planned] });
    const NONE_OPEN = { error: "No scenario is open: a cleanup is tried for the test of the scenario being written." };
    // Before its session begins, no scenario is open.
    assert.deepEqual(await proposals.cleanupTool()!.execute({ source: "ledger-db", statements: [SQL] }), NONE_OPEN);
    assert.ok("error" in ((await proposals.tool().execute({ cleanup: true })) as object));
    proposals.begin(BLIND);
    assert.equal(proposals.cleanupTool()?.name, "try_cleanup");
    assert.ok("cleanup" in (proposals.tool().parameters as { properties: object }).properties);
    const content = acted(skeleton(planned, false));
    await proposals.trialTool().execute({ content });
    assert.equal(reads(), 1);
    const refused = (await proposals.tool().execute({ cleanup: true })) as { error: string };
    assert.match(refused.error, /^Refused \(PROPOSE-CLEANUP\): scenario open-ledger tried no cleanup that touched a row and undid what its test wrote\./);
    await proposals.cleanupTool()!.execute({ source: "ledger-db", statements: [SQL] });
    // Kept, the cleanup is given as the post-script the test runs at its end, the repository made ready for it.
    const asked = (await proposals.tool().execute({ cleanup: true })) as { error: string };
    const path = "apps/ledger/tests/ledger/listing/open-ledger.spec.ts";
    const post = [
      'import { cleanDatabase } from "../../../../../database-cleanup.ts";',
      "",
      "test.afterAll(async () => {",
      '  await cleanDatabase("LEDGER_DB_URL", [',
      `    { sql: ${JSON.stringify(SQL)}, rows: 1 },`,
      "  ]);",
      "});",
    ].join("\n");
    assert.ok(asked.error.startsWith(`Refused (PROPOSE-CLEANUP): the test does not run its cleanup at its end. Add this post-script to ${path},`));
    assert.ok(asked.error.includes(`\n${post}\n`));
    assert.equal(readFileSync(join(own, "database-cleanup.ts"), "utf8"), DATABASE_CLEANUP);
    assert.deepEqual(installed, [DATABASE_CLEANUP_PACKAGES]);
    assert.match(String(await proposals.trialTool().execute({ content: `${content}\n${post}\n` })), /^Run of the file: passed\./);
    await proposals.tool().execute({ cleanup: true });
    assert.deepEqual(
      proposals.accepted.map((test) => test.cleanup),
      [{ source: "ledger-db", variable: "LEDGER_DB_URL", statements: [SQL], trial, at: NOW }],
    );
    // Once its scenario is closed, none is.
    assert.deepEqual(await proposals.cleanupTool()!.execute({ source: "ledger-db", statements: [SQL] }), NONE_OPEN);
  });

  it("never lets a test run SQL that no trial kept, more rows than its trial, or a step written otherwise", async () => {
    const planned = { ...scenario("ledger", []), effect: "write" as const };
    const cleanups = new CleanupTrials(
      new Map([["ledger-db", { database: ledger().database, variable: "LEDGER_DB_URL" }]]),
      new Journal(),
      () => new Date(NOW),
    );
    const paths: string[] = [];
    const runner: TestRunner = { run: async (test) => (paths.push(test.path), passing.run(test)) };
    const proposals = new TestProposals({ ...rules(runner), cleanups }, new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    const content = acted(skeleton(planned, false));
    const calling = (steps: string, variable = "LEDGER_DB_URL") =>
      `${content}\ntest.afterAll(async () => {\n  await cleanDatabase("${variable}", [${steps}]);\n});\n`;
    const refused = async (text: string) => ((await proposals.trialTool().execute({ content: text })) as { error: string }).error;
    assert.match(
      await refused(calling(`{ sql: ${JSON.stringify(SQL)}, rows: 1 }`)),
      /^Refused \(TEST-CLEANUP\): it runs SQL in a database with cleanDatabase, and no trial of try_cleanup kept its statements\./,
    );
    await proposals.trialTool().execute({ content });
    await cleanups.tool(() => planned.id).execute({ source: "ledger-db", statements: [SQL] });
    assert.match(
      await refused(calling('{ sql: "DELETE FROM ledger WHERE id > 0", rows: 1 }')),
      /\(TEST-CLEANUP\): its cleanup runs DELETE FROM ledger WHERE id > 0, which no trial of try_cleanup kept\./,
    );
    assert.match(
      await refused(calling(`{ sql: ${JSON.stringify(SQL)}, rows: 5 }`)),
      /\(TEST-CLEANUP\): its cleanup lets .* touch 5 rows, more than the 1 of its trial\./,
    );
    assert.match(
      await refused(calling(`{ sql: \`${SQL}\`, rows: 1 }`)),
      /\(TEST-CLEANUP\): its cleanup is not written as the harness gives it\. Write it as follows:\n/,
    );
    assert.match(await refused(calling(`{ sql: ${JSON.stringify(SQL)}, rows: 1 }`, "OTHER_DB_URL")), /its cleanup is not written as the harness gives it/);
    assert.equal(paths.length, 2, "only the runs of the test without SQL ran: its first run and the run again after it passed");
  });

  it("gives the post-script before any run, says when the repository cannot take it, and keeps a test that does not run it without it", async () => {
    const planned = { ...scenario("ledger", []), effect: "write" as const };
    const cleanups = new CleanupTrials(
      new Map([["ledger-db", { database: ledger().database, variable: "LEDGER_DB_URL" }]]),
      new Journal(),
      () => new Date(NOW),
    );
    const bare = mkdtempSync(join(tmpdir(), "oqas-cleanup-"));
    const postScript = new CleanupPostScript(bare, new WrittenFiles(bare), async () => {
      throw new Error("npm ERR! network");
    });
    const proposals = new TestProposals({ ...rules(passing), cleanups }, new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    // Tried before any run, the cleanup could not be compared, and is kept with a note.
    await cleanups.tool(() => planned.id).execute({ source: "ledger-db", statements: [SQL] });
    const given = (await proposals.tool().execute({ cleanup: true })) as { error: string };
    assert.match(given.error, /\(PROPOSE-CLEANUP\): the test does not run its cleanup at its end\./);
    const failing = new TestProposals({ ...rules(passing), cleanups, postScript }, new Journal(), { scenarios: [planned] });
    failing.begin(BLIND);
    await failing.trialTool().execute({ content: acted(skeleton(planned, false)) });
    const refused = (await failing.tool().execute({ cleanup: true })) as { error: string };
    assert.match(refused.error, /\(PROPOSE-CLEANUP\): The packages of the cleanup could not be installed in the test repository: npm ERR! network/);
    await failing.tool().execute({});
    assert.deepEqual(
      failing.accepted.map((test) => test.cleanup),
      [undefined],
    );
  });

  it("says why the repository could not be made ready for the post-script, and installs nothing it already has", async () => {
    const own = mkdtempSync(join(tmpdir(), "oqas-cleanup-"));
    writeFileSync(join(own, "package.json"), '{ "devDependencies": { "pg": "8.23.1" } }\n');
    const installed: unknown[] = [];
    assert.equal(await new CleanupPostScript(own, new WrittenFiles(own), async (packages) => void installed.push(packages)).ready(), undefined);
    assert.deepEqual(installed, []);
    const bare = mkdtempSync(join(tmpdir(), "oqas-cleanup-"));
    const failing = new CleanupPostScript(bare, new WrittenFiles(bare), async () => {
      throw new Error("npm ERR! network");
    });
    assert.equal(await failing.ready(), "The packages of the cleanup could not be installed in the test repository: npm ERR! network");
  });

  it("is neither offered nor kept when no database may be cleaned, or when the agent does not ask for it", async () => {
    const planned = { ...scenario("ledger", []), effect: "write" as const };
    const bare = new TestProposals(rules(passing), new Journal(), { scenarios: [planned] });
    assert.equal(bare.cleanupTool(), undefined);
    assert.ok(!("cleanup" in (bare.tool().parameters as { properties: object }).properties));
    const cleanups = new CleanupTrials(
      new Map([["ledger-db", { database: { activity: async () => new Map(), trial: async () => trial }, variable: "LEDGER_DB_URL" }]]),
      new Journal(),
      () => new Date(NOW),
    );
    const proposals = new TestProposals({ ...rules(passing), cleanups }, new Journal(), { scenarios: [planned] });
    proposals.begin(BLIND);
    await proposals.trialTool().execute({ content: acted(skeleton(planned, false)) });
    await proposals.cleanupTool()!.execute({ source: "ledger-db", statements: [trial.statements[0]!.sql] });
    await proposals.tool().execute({});
    assert.deepEqual(
      proposals.accepted.map((test) => test.cleanup),
      [undefined],
    );
  });
});
