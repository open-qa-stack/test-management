import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import {
  resetApplications,
  restoredApplications,
  CONFIG_FILE_NAME,
  GLOBAL_SETUP,
  GLOBAL_SETUP_FILE,
  PLAYWRIGHT_CONFIG,
  PLAYWRIGHT_CONFIG_MARK,
  isReadIn,
  settledKnowledgeBase,
  validateKnowledgeBase,
  validateSourceCard,
  validateSourceManifest,
  type AgentEvent,
  type AgentRuntime,
  type KnowledgeBase,
  type DomainSetting,
  type Knowledge,
  type PlanReview,
  type PlannedScenario,
  type ResolvedConfig,
  type ScenarioLevel,
  type SourceCard,
  type StopReason,
  type TerminalEvent,
  type TestCheck,
  type TestPlan,
  type TestRunner,
  type ToolDefinition,
  type TraceLine,
  type TracePhase,
  type UncoveredRequest,
  modelOrigin,
  type MemoryStorePort,
  blockCatalog,
  testFolders,
  type SharedBrowserReader,
} from "@open-qa-stack/domain";
import { blockSources, CleanupTransaction, PlaywrightReference, playwrightTools, type BrowserAccess } from "@open-qa-stack/tools";
import { CleanupPostScript, npmInstall } from "./cleanup-post-script.ts";
import { CleanupTrials, type CleanupDatabase, type CleanupSource } from "./cleanup-trials.ts";
import { agentMemory } from "../common/agent-memory.ts";
import { sharedBrowserTool } from "../common/shared-browser-tool.ts";
import { runAgentTask, taskEnd, taskLimits, type AgentTask } from "../common/agent-task.ts";
import { usageOf } from "../common/model-usage.ts";
import { Journal, type JournalEntry } from "../common/journal.ts";
import { testLanguageRule } from "../common/language-rules.ts";
import { PersonDelivery } from "../common/person-delivery.ts";
import { AgentQuestions } from "../arbiter/agent-questions.ts";
import { Arbiter } from "../arbiter/arbiter.ts";
import type { Inbox } from "../common/inbox.ts";
import { runTrace } from "../common/run-trace.ts";
import type { Trace } from "../common/trace.ts";
import { TracedPhases } from "../common/traced-phases.ts";
import { KNOWLEDGE_BASE_FILE_NAME } from "../cartographer/cartographer.ts";
import { CARDS_FOLDER } from "../source-cartographer/source-cartographer.ts";
import { DESIGNS_FOLDER, type DesignedTest, type DesignState, type TestClass } from "./design-state.ts";
import { MANIFEST_FILE } from "../source-workflow/source-folder.ts";
import { mappedFeatures, mappedScreens } from "./mapped-features.ts";
import { KnowledgeMap, type WrittenSource } from "./knowledge-map.ts";
import { CodeReviewer } from "../code-reviewer/code-reviewer.ts";
import { codeReviewerInstructions, codeReviewerValues } from "../code-reviewer/code-reviewer-prompt.ts";
import { CoherenceReviewer } from "../coherence-reviewer/coherence-reviewer.ts";
import { StateReviewer } from "../plan-reviewer/state-reviewer.ts";
import { PlanReviewer } from "../plan-reviewer/plan-reviewer.ts";
import { PLAN_FILE_SUFFIX, planFileText, type PlanRecord } from "./plan-file.ts";
import { MADE_UP, PlanProposal } from "./plan-proposal.ts";
import type { KnownRoutes } from "./known-routes.ts";
import type { MadeRecords } from "./made-records.ts";
import type { RecordLedger } from "./record-ledger.ts";
import { PLANNER_INSTRUCTIONS, PLANNER_VALUES, planRequest } from "./planner-prompt.ts";
import { firstApiKeys } from "./api-context.ts";
import { sessionTools, type SessionTools } from "./session-tools.ts";
import { declaredAddresses, declaredSecrets, forbiddenByApplication, runVariables, TEST_MODULE, testPackages } from "./spec-rules.ts";
import { PageObjects } from "./page-objects.ts";
import { reusedBlocks } from "./reused-blocks.ts";
import { replayBlocks } from "./block-replay.ts";
import {
  coveringTests,
  earlierScenarios,
  existingTestTools,
  existingTests,
  interruptedScenarios,
  isApiTest,
  plannedTests,
  type ExistingTest,
} from "./existing-tests.ts";
import { ensureFixtures } from "./test-fixtures.ts";
import { uncomparedScreens, withComparisons } from "./visual-scenarios.ts";
import { WrittenFiles } from "./written-files.ts";
import { SESSION_END, TestProposals, type AcceptedTest } from "./test-proposals.ts";
import { TestRepairs, type TestRepair } from "./test-repairs.ts";
import { TestRepository } from "./test-repository.ts";
import { SheetWatch } from "./sheet-watch.ts";
import { writeRequest, writerInstructions, writerValues, type RepairedTest } from "./writer-prompt.ts";

/** Prefix of the branches the designer creates. */
export const BRANCH_PREFIX = "oqas/";

/** What a design needs. */
export interface DesignerOptions {
  /** The resolved configuration. */
  readonly config: ResolvedConfig;
  /** Absolute path of the test repository, the root of a git repository. */
  readonly repositoryRoot: string;
  /** Environment holding the connection strings and credentials the configuration names. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The runtime that opens the agent's session. */
  readonly runtime: AgentRuntime;
  /** The runtime that opens the sessions of the agents that review, when their model is another; `runtime` by default. */
  readonly reviewRuntime?: AgentRuntime;
  /** Where the memories of the agents are kept, which they recall and add to. */
  readonly memory: MemoryStorePort;
  /** What the system instructions of the agent that writes each test say of the test charter, after its prompt, such as `writerCharter` of the harness gives it. */
  readonly writerCharter: string;
  /** A check run on each test before it is accepted, such as one against the charter; none by default. */
  readonly check?: TestCheck;
  /** Runs each test against the application before it is kept, such as the `TrialRunner` of the harness. */
  readonly runner: TestRunner;
  /** What the developer wants tested, in their own words: a domain, a ticket, a rule, a journey; the whole knowledge base when absent. */
  readonly brief?: string;
  /** Decides whether the test plan may be carried out; every plan is accepted as it is by default. */
  readonly planReview?: PlanReview;
  /** Whether the agent that reviews plans is asked which scenarios verify what another already does, in sessions of its own; the harness compares them by their code alone otherwise. `false` by default. */
  readonly reviewPlan?: boolean;
  /** Whether the agent that reviews coherence reads each test that passed against its scenario, in a session of its own, before the test is kept: its findings are told once to the agent that wrote the test, and kept with it. `false` by default. */
  readonly reviewTests?: boolean;
  /** What the system instructions of the agent that reviews the quality of the code of each test that passed say of the test charter, after its prompt, such as `reviewerCharter` of the harness gives it. Its findings are told once to the agent that wrote the test, and kept with it. */
  readonly reviewerCharter?: string;
  /** Whether the agent that reviews the code of the tests does so, with `reviewerCharter`; `false` by default, and without that charter. */
  readonly reviewCode?: boolean;
  /** The levels of the pyramid of tests the plan is asked for; `smoke`, `functional` and `business` by default. */
  readonly levels?: readonly ScenarioLevel[];
  /**
   * The domains of the knowledge the plan is kept to, by their identifiers: the agent that plans is told those alone, and a
   * scenario of another domain is refused; every domain of the knowledge base when left out or empty.
   */
  readonly domains?: readonly string[];
  /** What a person set of the domains: those excluded are served to no agent, and those renamed are told by their name; nothing by default. */
  readonly domainSettings?: readonly DomainSetting[];
  /**
   * Whether the plan is of visual tests alone: the agent that plans says which states of the screens to compare, and the harness adds
   * the comparison of each with its reference.
   */
  readonly visual?: boolean;
  /**
   * Whether the plan is of the APIs alone: its agent calls the API of each application that has one in the environment, and opens
   * no browser; each test calls the API with the request fixture. The tests of the repository it reads are those of the APIs.
   */
  readonly api?: boolean;
  /**
   * Whether the APIs are tested in passes of their own: a pass of the screens then does nothing where no application has a
   * user interface in the environment, rather than plan the tests of an API there. `false` by default.
   */
  readonly apisApart?: boolean;
  /** Whether each step of a test ends with a screenshot attached to the report, as the charter may ask; the skeleton of a test then holds it. `false` by default. */
  readonly screenshots?: boolean;
  /** Name of the branch to create; `oqas/design-<date>` by default. */
  readonly branch?: string;
  /**
   * The branch of an earlier design to go on with, in place of a new one: it is checked out before anything is
   * read, so that the agents find the tests it holds, and the tests of this design are committed on it.
   */
  readonly continuedBranch?: string;
  /** How the browser starts and waits; a headless Chromium with the default waits otherwise. */
  readonly browser?: Pick<BrowserAccess, "launch" | "actionTimeoutMs" | "navigationTimeoutMs" | "settleTimeoutMs" | "watch">;
  /**
   * The databases the run reads without free queries, by their identifiers, such as `freeQueryRefusals` of the tools
   * finds them: no session is given the tool that runs one on them, and nothing it is told names it. None by default.
   */
  readonly withoutFreeQuery?: readonly string[];
  /** Receives each line of the trace as it is written, to follow the design while it runs. */
  readonly observe?: (line: TraceLine) => void;
  /** The inbox of the run: the session that plans and that of each scenario are given the messages a person sends while they are open, and recalled those delivered earlier in the run. No session hears anyone without it. */
  readonly inbox?: Inbox;
  /**
   * For a design a person asked to be questioned in, how long the answer of the person is waited for, in milliseconds,
   * before the arbiter answers in their place; the arbiter answers at once without it. A person is only waited for with an inbox.
   */
  readonly questionWaitMs?: number;
  /** Reads the browser of the instance the person asked the session from, as it is now: the agents that explore and write read it again; none for a session asked otherwise. */
  readonly sharedBrowser?: SharedBrowserReader;
  /** The round of the design this one is, when a design is made in several, each planning what the tests of those before leave out; the first by default. */
  readonly round?: number;
  /** The scenarios the plan may hold; no bound by default. */
  readonly maxScenarios?: number;
  /** The scenarios the earlier rounds planned: one of this plan that does and verifies what one of them does is set aside, whatever became of its test. */
  readonly planned?: readonly PlannedScenario[];
  /**
   * Where the scenarios the plans of the design accepted are kept with the calls of their steps, shared by its passes and
   * rounds: the agent that plans may do their steps again in one call. None by default.
   */
  readonly routes?: KnownRoutes;
  /**
   * The records the calls of the agents created since the run started, shared by its passes and rounds: a plan is
   * refused a scenario that names one it does not create. Those of each session alone by default.
   */
  readonly made?: MadeRecords;
  /**
   * The records the agents called an API on, from a run to the next, with the tests that rely on them: an agent that
   * changes one is warned. Those of each session alone by default.
   */
  readonly ledger?: RecordLedger;
  /** The clock of the dates; the system clock by default. */
  readonly now?: () => Date;
  /** Gives the identifier of each new test, written as its tag `@oqas-id-…`; a random UUID by default. */
  readonly newId?: () => string;
  /** Reaches a database a cleanup is tried on, from its connection string; PostgreSQL itself by default. */
  readonly cleanupDatabase?: (connectionString: () => string) => CleanupDatabase;
  /** Installs packages in the test repository, as development dependencies at exact versions; npm by default. */
  readonly installPackages?: (packages: readonly string[]) => Promise<void>;
  /** How tests that passed alone failed when the whole suite ran, by their path: the agent that repairs one is told it. None by default. */
  readonly suiteFailures?: ReadonlyMap<string, string>;
}

/** What a design produced. */
export interface DesignOutcome {
  /** Whether each scenario of the plan has a test that passed, or that fails because of the application. */
  readonly ok: boolean;
  /** The branch the tests were committed on, when they were: the one created, or the one gone on with; it is the one checked out. */
  readonly branch?: string;
  /** Where the design state was written, when it was. */
  readonly statePath?: string;
  /** Where the accepted plan was written, when the state was. */
  readonly planPath?: string;
  /** What the brief asks and the accepted plan leaves out, because the application does not allow it; none when the plan covers the brief, or without a plan. */
  readonly uncovered?: readonly UncoveredRequest[];
  /** The test of each scenario closed, in the order of the plan. */
  readonly tests: readonly DesignedTest[];
  /** The scenarios of the plan accepted, which a later round of the design plans no more; none without a plan. */
  readonly planned?: readonly PlannedScenario[];
  /** What the run checked, refused and wrote. */
  readonly journal: readonly JournalEntry[];
  /** Where the trace of the sessions is written, when a session started. */
  readonly tracePath?: string;
  /** The limit that cut the design short, when one stopped the session that plans before its plan, or the session of a scenario while it was open. */
  readonly stoppedBy?: StopReason["limit"];
  /** Whether the design stopped before its first session, on the test repository or the knowledge base: another pass would stop on them too. */
  readonly unstarted?: true;
  /** Whether the design repaired tests the repository has instead of planning new ones: the repair is the whole design. */
  readonly repaired?: true;
}

/** The types of the sources that tell why a run failed, which the session of every scenario may read. */
const INSPECTED = new Set<Knowledge["type"]>(["logs", "source-code"]);
/** The classes of the tests a design counts towards those it must give. */
/** The levels of the pyramid of tests a plan is asked for when the caller names none. */
const DEFAULT_LEVELS: readonly ScenarioLevel[] = ["smoke", "functional", "business"];
const COUNTED = new Set<TestClass>(["passed", "failing-application"]);

/**
 * The tests of a design that count towards those it must give: those that passed, and those that fail because of the application.
 *
 * @param tests - The tests of a design.
 * @returns Those that count, in their order.
 */
export function countedTests(tests: readonly DesignedTest[]): DesignedTest[] {
  return tests.filter((test) => COUNTED.has(test.classes.at(-1)!.class));
}

/** Accepts every plan as it is: the designer works on its own. */
const ACCEPT_EVERY_PLAN: PlanReview = { review: async () => ({ accepted: true }) };

/** A project of a Playwright configuration for the tests of an API, such as `ledger-api`, however it is written. */
const API_PROJECT = /-api\b/;
/** A project of a Playwright configuration for the journeys that start in an application, such as `shop-journeys`. */
const JOURNEYS_PROJECT = /-journeys\b/;
/** The line of the Playwright configuration the harness writes that gives a test of the screens the address of the API of its application. */
const API_ADDRESS = /process\.env\[variable\("OQAS_API_URL", application\.id\)\] = /;
/** The Playwright configuration of a test repository, at its root. */
const PLAYWRIGHT_CONFIG_FILE = "playwright.config.ts";

/**
 * The designer: from a brief and the knowledge base of the test repository, it plans then writes the
 * Playwright tests the brief needs on a new local branch, with the state of the design.
 *
 * @remarks
 * Before any session, the knowledge base must be readable, and the test repository must be the root of a git
 * repository with no tracked file changed and no untracked file outside the folders of the state and the knowledge base —
 * the configuration file, which the console rewrites, excepted — and no branch of the name to create; otherwise
 * nothing is written. A design that goes on with the branch of an earlier one needs that branch instead, which it checks out first, and commits its tests on it.
 *
 * A plan may hold no scenario, when the agent says why no test can do what the brief asks: the design then
 * writes its plan and its state, no test, and succeeds.
 *
 * A design runs in several sessions, each with its own tools, watches, browser and limits of the configured
 * autonomy. The first plans: the agent gets the brief and what the knowledge base holds for it, or the domains of
 * the knowledge base when nothing of it echoes the brief, not the knowledge base whole, which it explores by levels with
 * `knowledge_domain`, `knowledge_list` and `knowledge_read`; the browser tools of the applications, the tools of every knowledge source of the
 * environment — the bases read only, those of `withoutFreeQuery` without the tool that runs a free query — and the notes. It submits the scenarios of a test plan with
 * `propose_plan`, in as many calls as the harness asks for what is left to cover, each step
 * citing the actions of its exploration that did it: the harness writes in the plan the lines of code of
 * those actions and the element the screens showed each expected text in. `planReview` accepts or refuses
 * the plan; refused, the design stops and no test is written; accepted, the session is over, and its tools
 * refuse every later call.
 *
 * Each scenario of the plan is then written in a session of its own, in order, which is given the sheet of
 * the scenario and nothing else of the plan, nor anything the session that planned saw: the agent runs the
 * test with `run_test`, through `runner`, against the application, then closes the scenario with
 * `propose_test`, every run counting against the limits of the session. The test of a scenario is kept with
 * the text of its last run: as passed, or as failing with the cause the agent gives; its verdict is the
 * harness's. No test is lost: a scenario whose session ends before the agent closed it keeps its last file,
 * classed as unfinished. Once the sessions are over, the tests, in the folder of their application, the
 * design state, which classes each of them, and the file of the plan are committed on a new branch from the
 * revision checked out, which stays checked out. Nothing contacts a remote. A design succeeds once each
 * scenario of its plan has a test that passed or that fails because of the application, those classed as
 * duplicates set apart; with fewer, those kept are still written and the design fails.
 *
 * The plan accepted is written with the state, to a file the state names: a page a person reads, then the
 * record the harness reads again. A limit that cuts the session of a scenario while it is open stops the
 * design, which keeps its plan, even without a test, and its tests in its state. Resumed from that state
 * and that file, it checks out its branch, plans nothing, writes each scenario not closed in a session of
 * its own, from the first of them, and commits the tests it adds on the same branch, with the state updated.
 */
export class Designer {
  private readonly options: DesignerOptions;

  /** @param options - What the design needs. */
  public constructor(options: DesignerOptions) {
    this.options = options;
  }

  /**
   * Runs a design.
   *
   * @returns The branch and the tests written, if any, and the journal.
   * @throws Error when a session cannot be opened, a file cannot be written, or git refuses the branch or the commit.
   */
  /**
   * The trials of cleanups in the databases the configuration lets the agents clean, `writes: "cleanup"`: each reached
   * by the variable of its connection string, read when a trial runs.
   */
  #cleanups(sources: readonly Knowledge[], env: Readonly<Record<string, string | undefined>>, journal: Journal, now: () => Date): CleanupTrials {
    const reach = this.options.cleanupDatabase ?? ((connectionString: () => string) => new CleanupTransaction(connectionString));
    const databases = new Map<string, CleanupSource>();
    for (const source of sources)
      if (source.type === "postgresql" && source.writes === "cleanup") {
        const variable = source.connectionStringEnv;
        const database = reach(() => {
          const value = env[variable];
          if (value === undefined || value === "") throw new Error(`Environment variable ${variable} is not set.`);
          return value;
        });
        databases.set(source.id, { database, variable });
      }
    return new CleanupTrials(databases, journal, now);
  }

  /** The tool the agents read again the browser the session was asked from, when it was. */
  #sharedBrowser(): ToolDefinition[] {
    const { sharedBrowser } = this.options;
    return sharedBrowser === undefined ? [] : [sharedBrowserTool(sharedBrowser)];
  }

  public async run(): Promise<DesignOutcome> {
    const { config, repositoryRoot, env } = this.options;
    // The trace opens with the session: a design stopped before it writes nothing to the test repository.
    let trace: Trace | undefined;
    const traced = () => (trace === undefined ? {} : { tracePath: trace.path });
    let phase: TracePhase = "plan";
    const journal = new Journal((entry) => trace?.harness(phase, { type: "journal", level: entry.level, message: entry.message }));
    const failed = (message: string, stoppedBy?: StopReason["limit"]): DesignOutcome => {
      journal.record("error", message);
      return { ok: false, tests: [], journal: journal.entries(), ...traced(), ...(stoppedBy === undefined ? {} : { stoppedBy }) };
    };
    const unstarted = (message: string): DesignOutcome => ({ ...failed(message), unstarted: true });
    const now = this.options.now ?? (() => new Date());
    const start = now();
    const repository = new TestRepository(repositoryRoot);
    const { continuedBranch } = this.options;
    const id = await freeId(`design-${start.toISOString().replace(/[-:]|\.\d+/g, "")}`, async (candidate) => {
      // A design started in the same second as one before it, as the rounds of a batch may be, takes the next number.
      const named = continuedBranch === undefined && this.options.branch === undefined && (await repository.hasBranch(`${BRANCH_PREFIX}${candidate}`));
      return named || existsSync(join(repositoryRoot, config.repository.stateDir, DESIGNS_FOLDER, `${candidate}.json`));
    });
    const branch = continuedBranch ?? this.options.branch ?? `${BRANCH_PREFIX}${id}`;
    // The console writes the configuration file when a person saves a revision: that change is not the developer's.
    const reserved = [config.repository.stateDir, config.repository.knowledgeDir, CONFIG_FILE_NAME];
    const problems = await repository.problems(branch, reserved, continuedBranch !== undefined);
    for (const problem of problems) journal.record("error", problem);
    if (problems.length > 0) return unstarted("No branch was created and no file was written.");
    if (continuedBranch !== undefined && (await repository.branch()) !== continuedBranch) await repository.switchTo(continuedBranch);
    const { brief } = this.options;
    const knowledgeBase = await this.knowledgeBase();
    if (typeof knowledgeBase === "string") return unstarted(`No test was designed: ${knowledgeBase}`);

    // A design of the API tests the applications that have one in the environment: it calls them, and opens no browser.
    const api = this.options.api === true;
    const applications = config.applications.filter((application) =>
      application.environments.some((environment) => environment.name === knowledgeBase.environment && (!api || (environment.apis ?? []).length > 0)),
    );
    // A pass of the APIs where none is has nothing to do: it says so, and the passes go on.
    if (api && applications.length === 0) {
      journal.record("info", `No test of an API was designed: no application has an API in the environment ${knowledgeBase.environment}.`);
      return { ok: true, tests: [], journal: journal.entries() };
    }
    // A test of an API runs in a Playwright project of its own, whose base address is the API: a configuration made before
    // such projects would run it with the address of the screens. One the harness wrote is brought up to date on the branch
    // of the design, with its tests, for the person to see when they review it; one a team wrote is theirs to change.
    const playwrightConfig = await readFile(join(repositoryRoot, PLAYWRIGHT_CONFIG_FILE), "utf8").catch(() => undefined);
    const marked = playwrightConfig?.includes(PLAYWRIGHT_CONFIG_MARK) === true;
    const projectless = api && playwrightConfig !== undefined && !API_PROJECT.test(playwrightConfig);
    if (projectless && !marked)
      return failed(
        `No test of an API was designed: the playwright.config.ts of the test repository has no project for the tests of an API, such as ${applications[0]!.id}-api, so they would run with the address of the screens. Give each application that has an API a project of its own, its testDir the folder tests/api of the application and its baseURL the address of its API ending with a slash, as a new test repository has it; then design again.`,
      );
    // So is one the harness wrote before it gave the tests of the screens the address of each API, which a test that prepares its data calls.
    // So is one written before the data of each application were reset before each run, by the setup it names.
    // So is one written before the journeys across applications had a project for each application they start in.
    const outdated =
      marked &&
      (projectless || !API_ADDRESS.test(playwrightConfig!) || !playwrightConfig!.includes(GLOBAL_SETUP_FILE) || !JOURNEYS_PROJECT.test(playwrightConfig!));
    // A journey goes to the folder of the journeys where a project runs it; with the tests of its application in a configuration a team wrote without one.
    const journeysRun = !(playwrightConfig !== undefined && !marked && !JOURNEYS_PROJECT.test(playwrightConfig));
    // Where the APIs have passes of their own, a pass of the screens where none is has nothing to do either.
    const screened = applications.some((application) =>
      application.environments.some((environment) => environment.name === knowledgeBase.environment && environment.uiUrl !== undefined),
    );
    if (this.options.apisApart === true && !api && !screened) {
      journal.record("info", `No test of the screens was designed: no application has a user interface in the environment ${knowledgeBase.environment}.`);
      return { ok: true, tests: [], journal: journal.entries() };
    }
    const packages = testPackages(await readFile(join(repositoryRoot, "package.json"), "utf8").catch(() => undefined));
    const readable = config.knowledge.filter((source) => isReadIn(source, knowledgeBase.environment));
    // The sources a scenario may cite and a tool may belong to: the knowledge base is a map, not a limit.
    const owners = [
      ...new Set([
        ...knowledgeBase.sources.map((source) => source.id),
        ...readable.map((source) => source.id),
        ...applications.map((application) => application.id),
      ]),
    ];
    const scope = {
      config,
      repositoryRoot,
      env,
      environment: knowledgeBase.environment,
      applications,
      sources: readable,
      withoutFreeQuery: this.options.withoutFreeQuery ?? [],
      start,
      browser: this.options.browser,
      api,
      ...(this.options.made === undefined ? {} : { made: this.options.made }),
      ...(this.options.ledger === undefined ? {} : { ledger: this.options.ledger }),
    };
    const opened = runTrace(this.options, `design-${knowledgeBase.environment}`, now);
    trace = opened;
    const phases = new TracedPhases(opened, "plan");
    const used = { iterations: 0, actions: 0, durationMs: 0 };
    /**
     * Runs one session of the design in the phase of its trace its caller opened, under limits of its own, and gives how
     * it ended. The phase ends as done when the session ended with what it was for, as `settled` tells. The session hears the
     * person while `listening` tells it may still act on what they say; as long as it is open by default.
     */
    const sessionOf = async (
      name: "plan" | "write",
      session: SessionTools,
      task: Pick<AgentTask, "agent" | "instructions" | "values" | "tools" | "request" | "reminder">,
      settled: () => boolean,
      listening?: () => boolean,
    ): Promise<TerminalEvent> => {
      const events: AgentEvent[] = [];
      const sent = (text: string) => opened.harness(name, { type: "message", text });
      const received = (event: AgentEvent) => {
        opened.agent(name, event);
        if (event.type === "tool-error") journal.record("error", `${event.tool}: ${event.message}`);
      };
      // A session of its own leads the design while it is open: the person speaks to it, never to a session that reviews for it.
      const { inbox } = this.options;
      const person =
        inbox === undefined
          ? {}
          : { person: new PersonDelivery(inbox, ({ number, text }) => opened.harness(name, { type: "person", message: number, text }), listening) };
      const whole = { ...task, events, sent, received, ...person };
      await runAgentTask(this.options.runtime, whole, taskLimits(config)).finally(() => session.close());
      const { last, counters } = taskEnd(events);
      used.iterations += counters.iterations;
      used.actions += counters.actions;
      used.durationMs += Math.round(counters.elapsedMs);
      if (last.type === "error") journal.record("error", `The session failed: ${last.error.message}`);
      if (last.type === "stopped") journal.record("error", `The task reached its ${last.reason.limit} limit; no test was written for the scenario under way.`);
      opened.harness(name, { type: "usage", ...usageOf(counters) });
      phases.end(last.type === "stopped" ? "truncated" : last.type === "end" && settled() ? "done" : "failed");
      return last;
    };
    /** Runs one session of the agent that reviews the plan, under the limits of a task: its lines of the trace are those of `review`, and what it used is added to the design. */
    const reviewed = async (task: Pick<AgentTask, "agent" | "instructions" | "values" | "tools" | "request" | "reminder">): Promise<TerminalEvent> => {
      const events: AgentEvent[] = [];
      const sent = (text: string) => opened.harness("review", { type: "message", text });
      await runAgentTask(
        this.options.reviewRuntime ?? this.options.runtime,
        { ...task, events, sent, received: (event) => opened.agent("review", event) },
        taskLimits(config),
      );
      const { last, counters } = taskEnd(events);
      used.iterations += counters.iterations;
      used.actions += counters.actions;
      used.durationMs += Math.round(counters.elapsedMs);
      opened.harness("review", { type: "usage", ...usageOf(counters) });
      return last;
    };
    // The fixtures and the page objects written for this design are put back as they were unless its tests are committed with them.
    const written = new WrittenFiles(repositoryRoot);
    if (outdated) {
      await written.write(PLAYWRIGHT_CONFIG_FILE, PLAYWRIGHT_CONFIG);
      await written.write(GLOBAL_SETUP_FILE, GLOBAL_SETUP);
      journal.record(
        "info",
        `The ${PLAYWRIGHT_CONFIG_FILE} of the test repository, which an earlier version of the harness wrote, is brought up to date on the branch of the design: each application that has an API gets a project for its tests, and its tests of the screens the address of that API; the data of each application whose environment gives a command to reset them are reset before each run, by ${GLOBAL_SETUP_FILE}; the journeys across applications that start in each application have a project of their own.`,
      );
    }
    // An agent that doubts asks: the person who asked to be questioned first, within the wait, else the arbiter in their place.
    const waiting = this.options.inbox !== undefined && this.options.questionWaitMs !== undefined;
    const questions = new AgentQuestions({
      arbiter: new Arbiter(reviewed),
      journal,
      ...(brief === undefined ? {} : { brief }),
      ...(waiting ? { person: { inbox: this.options.inbox!, waitMs: this.options.questionWaitMs! } } : {}),
    });
    let committed = false;
    // A session that throws leaves its phase ended as failed.
    try {
      const session = sessionTools(scope);
      const levels = this.options.levels ?? DEFAULT_LEVELS;
      const round = this.options.round ?? 1;
      // What the repository already tests: the agent that plans reads it, and a scenario one of these tests covers is set aside.
      // A test of an API and a test of the screens never verify the same thing: a plan reads, and is compared with, the tests of its kind alone.
      const present = (await existingTests(repositoryRoot, testFolders(config.repository))).filter((test) => isApiTest(test.path, config.repository) === api);
      const paths = present.map((test) => test.path);
      const existing = await coveringTests(repositoryRoot, config.repository.stateDir, paths);
      // A brief that asks to fix tests the repository has is a repair, which the agent asks for instead of a plan.
      const repairs = new TestRepairs(await plannedTests(repositoryRoot, config.repository.stateDir, paths), paths, () => plan.drafted, journal);
      const cards = await this.cards(knowledgeBase);
      const plan = new PlanProposal(
        {
          sources: owners,
          applications: applications.map((application) => application.id),
          domains: knowledgeBase.domains.map((domain) => domain.id),
          levels,
          secrets: declaredSecrets(config, env),
          addresses: declaredAddresses(config),
          accounts: config.applications.flatMap((application) => (application.authentication.accounts ?? []).map((account) => account.name)),
          screens: session.screens,
          reads: session.reads,
          review: this.options.planReview ?? ACCEPT_EVERY_PLAN,
          ...(this.options.reviewPlan === true ? { judge: new PlanReviewer(reviewed), stateJudge: new StateReviewer(reviewed) } : {}),
          existing,
          ...(this.options.planned === undefined
            ? {}
            : {
                earlier: earlierScenarios(this.options.planned),
                citedEarlier: this.options.planned.flatMap((scenario) =>
                  scenario.sources.filter(({ item }) => item !== undefined).map(({ source, item }) => `${source} ${item}`),
                ),
                writtenEarlier: this.options.planned
                  .filter((scenario) => scenario.effect === "write")
                  .flatMap((scenario) => scenario.data.filter((entry) => entry.from === MADE_UP).map((entry) => entry.value)),
              }),
          ...(this.options.routes === undefined ? {} : { routes: this.options.routes }),
          ...(this.options.maxScenarios === undefined ? {} : { maxScenarios: this.options.maxScenarios }),
          reset: resetApplications(applications, knowledgeBase.environment),
          restored: restoredApplications(applications, knowledgeBase.environment),
          // An API has no screen: what a user does on the screens is for the plans of the screens.
          features: api
            ? []
            : mappedFeatures(
                cards,
                applications.map((application) => application.id),
              ),
          ...(round > 1 ? { later: true } : {}),
          ...(this.options.visual === true
            ? {
                visual: true,
                uncompared: uncomparedScreens(existing),
                mapped: mappedScreens(
                  cards,
                  applications.map((application) => application.id),
                ),
              }
            : {}),
          ...(api ? { api: true } : {}),
          ...(this.options.apisApart === true && !api ? { apisApart: true } : {}),
          now,
        },
        journal,
      );
      const offered = [...session.screens.tools(), ...session.reads.tools()];
      // The scenarios planned before are done again through the tools of this session, which number and watch their actions.
      const replay = this.options.routes?.tool(session.screens.tools());
      const reach = { knowledge: config.knowledge, applications: applications.map((application) => application.id) };
      const map = new KnowledgeMap(knowledgeBase, cards, offered, owners, await this.written(knowledgeBase), reach);
      const request = planRequest(brief, knowledgeBase.environment, map.domains(), applications, levels, this.options.visual === true, {
        round,
        api,
        apisApart: this.options.apisApart === true,
        ...(this.options.maxScenarios === undefined ? {} : { maxScenarios: this.options.maxScenarios }),
      });
      const notes = agentMemory(config, this.options.memory, env, { role: "planner", task: id, now });
      const tools = [
        ...map.toolset(),
        ...existingTestTools(present),
        ...offered,
        ...(replay === undefined ? [] : [replay]),
        ...this.#sharedBrowser(),
        ...notes,
        questions.tool("planner"),
        repairs.tool(),
        plan.tool(),
      ].map((tool) => endedWithPlan(tool, plan, repairs));
      // What the plan says of each scenario, its title and its steps, is what its test says: it is written in the language of the tests.
      const testLanguage = testLanguageRule(config.design.testLanguage);
      const reminder = () => (repairs.chosen === undefined ? plan.reminder() : undefined);
      const task = { agent: "planner" as const, instructions: `${PLANNER_INSTRUCTIONS}\n\n${testLanguage}`, values: PLANNER_VALUES, tools, request, reminder };
      // Once its plan is accepted or refused, or a repair asked, the session that plans can act on nothing: a message then waits for the agent that writes.
      const open = () => plan.accepted === undefined && plan.refused === undefined && repairs.chosen === undefined;
      const settled = () => plan.accepted !== undefined || plan.drafted || repairs.chosen !== undefined;
      // A design that goes on with the branch of one a limit stopped writes the scenarios that one planned and left: it plans nothing again.
      const pass = { api, visual: this.options.visual === true, levels, pageObjects: config.design.architecture === "page-objects" };
      const resumed = continuedBranch === undefined ? [] : await interruptedScenarios(repositoryRoot, config.repository.stateDir, continuedBranch, pass);
      if (resumed.length > 0)
        journal.record(
          "info",
          `The design a limit stopped on ${continuedBranch} is gone on with: the scenarios its plan, as it was accepted, leaves without a test are written now, without planning again: ${resumed.map((scenario) => scenario.id).join(", ")}.`,
        );
      if (resumed.length === 0) phases.start("plan");
      const last = resumed.length > 0 ? undefined : await sessionOf("plan", session, task, settled, open);
      // A session that ends once scenarios are kept closes the plan with them: none is lost.
      await plan.close();
      if (plan.refused !== undefined) return failed(`No test was written: the plan was refused: ${plan.refused}`);
      // The scenarios of a repair are those of the plans that wrote its tests, as they were accepted then; so are those gone on with.
      const repairing = repairs.chosen;
      const recorded = repairing !== undefined || resumed.length > 0;
      const accepted =
        repairing !== undefined ? { scenarios: repairing.map((repair) => repair.scenario) } : resumed.length > 0 ? { scenarios: resumed } : plan.accepted;
      const repaired = repairing === undefined ? undefined : repairedTests(repairing, present, this.options.suiteFailures);
      if (accepted === undefined)
        return failed(
          `No test was written: ${obtained(0)}, one per scenario of the plan is expected.`,
          // A design gone on with has its scenarios: only a session that planned leaves a plan unaccepted.
          last!.type === "stopped" ? last!.reason.limit : undefined,
        );
      // The visual scenarios the agent planned end with the comparison of their screen with its reference.
      let planned: TestPlan = recorded ? accepted : { ...accepted, scenarios: withComparisons(accepted.scenarios, config.design.visualTolerance) };
      // The agents that write and review code read the API of Playwright at the version the test repository installs.
      const playwright = playwrightTools(await PlaywrightReference.load(repositoryRoot));
      // How the tests are built is a matter of the configuration. Unless each test stands alone, they import their test from the
      // fixtures the repository shares, written now when it has none: they give each application that has a user interface.
      const { architecture, fixturesFile } = config.design;
      const { appsDir } = config.repository;
      const screened = config.applications.filter((application) => application.type !== "api").map((application) => application.id);
      const fixtures = architecture === "standalone" ? undefined : await ensureFixtures(repositoryRoot, fixturesFile, appsDir, screened, written);
      // The fixtures hold the page objects of each application: with them, each action of the plan on an element of a screen acts on
      // the page object of that screen, added to as needed.
      const given = config.applications.filter((application) => fixtures?.applications.includes(application.id));
      const pages = new PageObjects({ repositoryRoot, appsDir, applications: given });
      if (architecture === "page-objects" && !recorded) planned = { ...planned, scenarios: await pages.apply(planned.scenarios) };
      for (const file of await pages.files()) await written.write(file.path, file.content);
      // The blocks of the repository, which the test of each scenario imports rather than write their actions again.
      const sources = await blockSources(repositoryRoot, config.repository);
      const { items: blocks } = blockCatalog(sources.files, sources.importers, sources.journeys, sources.tests);
      const proposals = new TestProposals(
        {
          repositoryRoot,
          appsDir: config.repository.appsDir,
          testsDir: config.repository.testsDir,
          ...(journeysRun ? { journeysDir: config.repository.journeysDir } : {}),
          addresses: declaredAddresses(config),
          forbidden: forbiddenByApplication(config, knowledgeBase.environment),
          variables: runVariables(config),
          keys: firstApiKeys(applications, knowledgeBase.environment),
          secrets: declaredSecrets(config, env),
          ...(this.options.check === undefined ? {} : { check: this.options.check }),
          ...(this.options.reviewTests === true ? { coherence: new CoherenceReviewer(reviewed) } : {}),
          ...(this.options.reviewCode === true && this.options.reviewerCharter !== undefined
            ? {
                quality: new CodeReviewer(
                  reviewed,
                  {
                    instructions: `${codeReviewerInstructions(config.design.architecture)}\n\n${this.options.reviewerCharter}`,
                    values: codeReviewerValues(config.design.architecture),
                  },
                  playwright,
                ),
              }
            : {}),
          runner: this.options.runner,
          packages,
          ...(fixtures === undefined ? {} : { fixtures }),
          blocks,
          blocksDir: config.repository.blocksDir,
          blockFiles: written,
          screenshots: this.options.screenshots ?? false,
          now,
          ...(repaired === undefined ? {} : { repairs: repaired }),
          ...(this.options.newId === undefined ? {} : { newId: this.options.newId }),
          cleanups: this.#cleanups(readable, env, journal, now),
          postScript: new CleanupPostScript(repositoryRoot, written, this.options.installPackages ?? npmInstall(repositoryRoot)),
        },
        journal,
        planned,
      );
      // Each scenario not closed is written in a session of its own, which is given its sheet and nothing else of the plan.
      // A session that repairs a test the suite broke keeps what broke it, for the plans after it; the others only read the memory.
      const lessons = agentMemory(config, this.options.memory, env, { role: "writer", task: id, now });
      const recall = lessons.filter((tool) => tool.name === "recall");
      let stoppedBy: StopReason["limit"] | undefined;
      for (let scenario = proposals.scenario; scenario !== undefined; scenario = proposals.scenario) {
        // The session has the screens of the applications its scenario acts on, the sources the scenario cites, and those that tell why a run failed.
        const { application: about, sources: cites } = scenario;
        const cited = readable.filter((source) => INSPECTED.has(source.type) || cites.some((reference) => reference.source === source.id));
        const session = sessionTools({
          ...scope,
          applications: applications.filter((application) => [about, ...(scenario.applications ?? [])].includes(application.id)),
          sources: cited,
        });
        // The journal of the scenario belongs to the phase of its session, which opens once the scenario is: a phase that writes is
        // told with the scenario opened before it.
        phase = "write";
        proposals.begin(session);
        phases.start("write");
        // The skeleton is submitted in that phase, before the agent is called: its sheet ends with what that gave.
        await proposals.runSkeleton();
        const sheet = proposals.sheet!;
        const beyond = new SheetWatch(scenario, () => proposals.failedSoFar, journal);
        const looking = beyond.watched([...session.screens.tools(), ...session.reads.tools(), ...this.#sharedBrowser()]);
        const tools = [
          ...looking,
          ...(repaired?.get(scenario.id)?.suiteFailure === undefined ? recall : lessons),
          ...playwright,
          questions.tool("writer", `The test of the scenario "${scenario.title}".`),
          proposals.trialTool(),
          // A test that writes may come with the SQL that removes what it creates, tried and kept for a person to approve.
          ...(scenario.effect === "read" ? [] : [proposals.cleanupTool()].filter((tool) => tool !== undefined)),
          proposals.tool(),
        ];
        const request = writeRequest(
          sheet,
          [about, ...(scenario.applications ?? [])].map((id) => applications.find((application) => application.id === id)!),
          // Playwright itself is imported through the fixtures of the repository, when its tests share some.
          fixtures === undefined ? packages : [fixtures.path, ...packages.filter((name) => name !== TEST_MODULE)],
          knowledgeBase.environment,
          repaired?.get(scenario.id),
        );
        const task = {
          agent: "writer" as const,
          instructions: [writerInstructions(config.design.architecture, scenario.kind === "api"), this.options.writerCharter, testLanguage].join("\n\n"),
          values: writerValues(config.design.architecture, scenario.kind === "api"),
          tools,
          request,
          reminder: () => proposals.reminder(),
        };
        const last = await sessionOf("write", session, task, () => !proposals.writing);
        beyond.close();
        // A limit that cuts a scenario short stops the design; so does a session that failed.
        if (last.type === "stopped" && proposals.writing) stoppedBy = last.reason.limit;
        if (last.type === "error" || stoppedBy !== undefined) break;
        if (proposals.writing) proposals.giveUp(SESSION_END);
      }
      await proposals.flushBlocks();
      const tests = proposals.accepted;
      const kept = await Promise.all(
        tests.map(async ({ content, references, ...test }) => {
          // A block a test created is not one it reuses.
          const own = new Set((test.createdBlocks ?? []).map((block) => `${block.application}/${block.name}`));
          const reused = (await reusedBlocks(test.path, content, proposals.blocks)).filter((block) => !own.has(block));
          return {
            ...test,
            ...(references.length === 0 ? {} : { references: references.map((reference) => reference.path) }),
            ...(reused.length === 0 ? {} : { blocks: reused }),
          };
        }),
      );
      const creating = kept.filter((test) => test.createdBlocks !== undefined);
      if (creating.length > 0)
        journal.record(
          "info",
          `Blocks the tests create: ${creating.map((test) => `${test.path} (${test.createdBlocks!.map((block) => `${block.application}/${block.name} in ${block.path}: ${block.reason}`).join("; ")})`).join("; ")}.`,
        );
      // A block a repair changed is followed by every test that uses it: each runs again, with no agent.
      const blockReplay = await replayBlocks(this.options.runner, repositoryRoot, proposals.changedBlocks, blocks, tests);
      if (blockReplay !== undefined)
        journal.record(
          "info",
          `Blocks changed: ${blockReplay.blocks.join(", ")}. The tests that use them, run again: ${blockReplay.tests.map(({ path, verdict }) => `${path} ${verdict}`).join("; ")}.`,
        );
      const reusing = kept.filter((test) => test.blocks !== undefined);
      if (reusing.length > 0)
        journal.record("info", `Blocks the tests reuse: ${reusing.map((test) => `${test.path} (${test.blocks!.join(", ")})`).join("; ")}.`);
      // A plan without a scenario says why no test can do what the brief asks: it is kept, and there is nothing to write.
      if (planned.scenarios.length === 0)
        journal.record(
          "info",
          round > 1
            ? "No test was written: the plan holds no scenario, the tests already written covering the brief."
            : "No test was written: the plan holds no scenario, and says what the brief asks that no test can do.",
        );
      else if (kept.length === 0 && stoppedBy === undefined) return failed(`No test was written: ${obtained(0)}, one per scenario of the plan is expected.`);
      const record: PlanRecord = {
        formatVersion: 2,
        design: id,
        environment: knowledgeBase.environment,
        ...(brief === undefined ? {} : { brief }),
        // The scenarios, why the harness asked for no more, those set aside, and what the plan leaves out.
        ...planned,
      };
      const state: DesignState = {
        formatVersion: 4,
        producedAt: start.toISOString(),
        environment: knowledgeBase.environment,
        ...(brief === undefined ? {} : { brief }),
        plan: posix.join(config.repository.stateDir, DESIGNS_FOLDER, `${id}${PLAN_FILE_SUFFIX}`),
        branch,
        // A branch still to create starts from the revision checked out now.
        base: await repository.head(),
        model: modelOrigin(config.model),
        run: used,
        tests: kept,
        ...(blockReplay === undefined ? {} : { blockReplay }),
      };
      const statePath = posix.join(config.repository.stateDir, DESIGNS_FOLDER, `${id}.json`);
      await this.write(repository, state, statePath, record, tests, written.paths, journal);
      committed = tests.length > 0;
      const counted = countedTests(kept).length;
      // The count of the harness: each scenario of the plan is accounted for — by a test that counts, by another test that already
      // verifies it, or by the reason the agent that writes gave for which no test can do it. Nothing else closes a design.
      const classed = (name: TestClass) => kept.filter((test) => test.classes.at(-1)!.class === name);
      const unfeasible = classed("unfeasible");
      if (unfeasible.length > 0)
        journal.record(
          "info",
          `Scenarios of the plan without a test, the agent that writes having said why (${unfeasible.length} of ${record.scenarios.length}): ${unfeasible.map((test) => `${test.scenario} (${test.classes.at(-1)!.reason})`).join("; ")}`,
        );
      const expected = record.scenarios.length - classed("duplicate").length - unfeasible.length;
      if (counted < expected)
        journal.record(
          "error",
          `The design failed: ${obtained(counted)}, ${expected} ${expected === 1 ? "is" : "are"} expected, one per scenario of the plan.`,
        );
      return {
        ok: counted >= expected,
        ...(kept.length === 0 ? {} : { branch }),
        statePath: join(repositoryRoot, statePath),
        planPath: join(repositoryRoot, state.plan),
        uncovered: record.uncovered ?? [],
        tests: kept,
        planned: record.scenarios,
        journal: journal.entries(),
        tracePath: opened.path,
        ...(stoppedBy === undefined ? {} : { stoppedBy }),
        ...(repairing === undefined ? {} : { repaired: true }),
      };
    } finally {
      phases.close();
      // What was written for tests that were not committed is no one's: the next design writes it again.
      if (!committed) await written.revert();
    }
  }

  /**
   * Writes the state, the file of its plan and the new tests and, with a test at least, commits them on the branch, created if need be,
   * with the files written for them before.
   */
  private async write(
    repository: TestRepository,
    state: DesignState,
    statePath: string,
    plan: PlanRecord,
    tests: readonly AcceptedTest[],
    shared: readonly string[],
    journal: Journal,
  ): Promise<void> {
    const { repositoryRoot } = this.options;
    if (tests.length > 0 && !(await repository.hasBranch(state.branch))) await repository.createBranch(state.branch);
    const files: (readonly [string, string | Uint8Array])[] = [
      ...tests.map((test) => [test.path, test.content.endsWith("\n") ? test.content : `${test.content}\n`] as const),
      ...tests.flatMap((test) => test.references.map((reference) => [reference.path, reference.content] as const)),
      [state.plan, planFileText(plan)] as const,
      [statePath, `${JSON.stringify(state, null, 2)}\n`] as const,
    ];
    for (const [path, content] of files) {
      await mkdir(dirname(join(repositoryRoot, path)), { recursive: true });
      await writeFile(join(repositoryRoot, path), content);
    }
    if (tests.length === 0) {
      journal.record(
        "info",
        `The design state was written to ${statePath}, and its plan to ${state.plan}; no new test was written, and nothing was committed.`,
      );
      return;
    }
    const titles = new Map(plan.scenarios.map((scenario) => [scenario.id, scenario.title]));
    const line = (test: AcceptedTest) => {
      if (test.duplicates !== undefined) return `- ${test.path}: duplicate of ${test.duplicates}`;
      if (test.quarantine !== undefined) return `- ${test.path}: failing (${test.quarantine.cause})${stepOf(test.quarantine.failedStep)}`;
      return test.classes.at(-1)!.class === "unfinished" ? `- ${test.path}: unfinished (${test.closedBy})` : `- ${test.path}: ${titles.get(test.scenario)}`;
    };
    const message = [`test: add ${tests.length} generated Playwright tests`, "", ...tests.map(line)].join("\n");
    const committed = new Set(await repository.commit([...files.map(([path]) => path), ...shared], message));
    for (const test of tests) journal.record("info", `The test ${test.path} was written.`);
    const ignored = (path: string) => (committed.has(path) ? "" : ", which git ignores: it was not committed");
    journal.record("info", `The plan was written to ${state.plan}${ignored(state.plan)}.`);
    journal.record("info", `The design state was written to ${statePath}${ignored(statePath)}.`);
    journal.record("info", `The tests were committed on ${state.branch}; the active branch of the test repository is ${await repository.branch()}.`);
  }

  /** The knowledge base, kept to the domains the design is asked for, or why it cannot be read. */
  private async knowledgeBase(): Promise<KnowledgeBase | string> {
    const path = join(this.options.repositoryRoot, this.options.config.repository.knowledgeDir, KNOWLEDGE_BASE_FILE_NAME);
    const content = await readJson(path);
    if (content === undefined) return `the knowledge base ${path} cannot be read.`;
    const validation = validateKnowledgeBase(content);
    if (!validation.ok) return `the knowledge base ${path} does not match its schema: ${validation.errors.map((error) => error.message).join(" ")}`;
    const settings = this.options.domainSettings ?? [];
    const knowledgeBase = settledKnowledgeBase(validation.value, settings);
    if (knowledgeBase.domains.length === 0) return "every domain of the knowledge is excluded: take one back in the discovery, or with oqas knowledge restore.";
    const asked = this.options.domains ?? [];
    if (asked.length === 0) return knowledgeBase;
    const known = knowledgeBase.domains.map((domain) => domain.id);
    const excluded = settings.filter((setting) => setting.excluded && asked.includes(setting.id)).map(({ id }) => id);
    if (excluded.length > 0) return `the domain ${excluded.join(", ")} is excluded: take it back in the discovery, or with oqas knowledge restore.`;
    const unknown = asked.filter((domain) => !known.includes(domain));
    if (unknown.length > 0) return `the knowledge has no domain ${unknown.join(", ")}; its domains are ${known.join(", ")}.`;
    return { ...knowledgeBase, domains: knowledgeBase.domains.filter((domain) => asked.includes(domain.id)) };
  }

  /** The cards of the sources of the knowledge base that have a readable one. */
  private async cards(knowledgeBase: KnowledgeBase): Promise<Map<string, SourceCard>> {
    const folder = join(this.options.repositoryRoot, this.options.config.repository.knowledgeDir, CARDS_FOLDER);
    const read = await Promise.all(
      knowledgeBase.sources.map(async (source) => {
        const validation = validateSourceCard(await readJson(join(folder, `${source.id}.json`)));
        return validation.ok ? [[source.id, validation.value] as const] : [];
      }),
    );
    return new Map(read.flat());
  }

  /** What the workflow of each source of the knowledge base wrote beside its card, for those whose manifest can be read: the file of each domain, and its export. */
  private async written(knowledgeBase: KnowledgeBase): Promise<Map<string, WrittenSource>> {
    const cards = join(this.options.repositoryRoot, this.options.config.repository.knowledgeDir, CARDS_FOLDER);
    const read = await Promise.all(
      knowledgeBase.sources.map(async (source) => {
        const folder = join(cards, source.id);
        const validation = validateSourceManifest(await readJson(join(folder, MANIFEST_FILE)));
        if (!validation.ok) return [];
        const manifest = validation.value;
        const files = await Promise.all(
          manifest.domains.map(async (domain) => {
            const text = domain.file === undefined ? undefined : await readText(join(folder, domain.file));
            return text === undefined ? [] : [[domain.id, text] as const];
          }),
        );
        // A file of the manifest is one the harness wrote in the folder of the source.
        const written: WrittenSource = { manifest, files: new Map(files.flat()), read: (file) => readText(join(folder, file)) };
        return [[source.id, written] as const];
      }),
    );
    return new Map(read.flat());
  }
}

/** A text file, or `undefined` when it cannot be read. */
async function readText(path: string): Promise<string | undefined> {
  return readFile(path, "utf8").catch(() => undefined);
}

/** A tool that refuses every call once the plan is refused, the design being stopped, or accepted or a repair asked, the session that plans being over. */
function endedWithPlan(tool: ToolDefinition, plan: PlanProposal, repairs: TestRepairs): ToolDefinition {
  const ended = () =>
    plan.refused !== undefined ? plan.blocked() : plan.accepted !== undefined ? plan.closed() : repairs.chosen !== undefined ? repairs.closed() : undefined;
  return {
    ...tool,
    execute: async (args) => {
      const told = ended();
      return told === undefined ? tool.execute(args) : { error: told };
    },
  };
}

/** The tests a design repairs, with their text now, by the identifier of their scenario. */
function repairedTests(
  repairing: readonly TestRepair[],
  present: readonly ExistingTest[],
  suiteFailures: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, RepairedTest> {
  // A repair is only accepted for tests the repository has.
  return new Map(
    repairing.map(({ scenario, path, instruction }) => {
      const suiteFailure = suiteFailures.get(path);
      const content = present.find((test) => test.path === path)!.content;
      return [scenario.id, { path, content, ...(suiteFailure === undefined ? {} : { suiteFailure }), ...(instruction === undefined ? {} : { instruction }) }];
    }),
  );
}

/** Where a test kept failing failed, in words: the number of its step, when the title of the step gives it. */
function stepOf(failedStep: string | undefined): string {
  const number = failedStep === undefined ? undefined : /^(\d+)\. /.exec(failedStep)?.[1];
  return number === undefined ? "" : ` at step ${number}`;
}

/** How many tests a design obtained, in words. */
function obtained(count: number): string {
  return `${count} ${count === 1 ? "test was" : "tests were"} obtained`;
}

/** The JSON value of a file; `undefined` when it cannot be read or parsed. */
async function readJson(path: string): Promise<unknown> {
  return readFile(path, "utf8")
    .then(
      (text) => JSON.parse(text) as unknown,
      () => undefined,
    )
    .catch(() => undefined);
}

/**
 * The identifier of a design: the one given, or the first of it followed by a number from 2 that is not taken.
 *
 * @param stamp - The identifier the date of the design gives.
 * @param taken - Whether an identifier is already the one of another design.
 * @returns The identifier.
 */
async function freeId(stamp: string, taken: (candidate: string) => Promise<boolean>): Promise<string> {
  let id = stamp;
  for (let rank = 2; await taken(id); rank += 1) id = `${stamp}-${rank}`;
  return id;
}
