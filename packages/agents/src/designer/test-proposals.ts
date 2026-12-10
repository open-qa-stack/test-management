import type { CoherenceJudge } from "./coherence-judge.ts";
import type { QualityJudge } from "./quality-judge.ts";
import { CleanupPostScript } from "./cleanup-post-script.ts";
import type { CleanupTrials } from "./cleanup-trials.ts";
import { borneId, withTags } from "./scenario-tags.ts";
import { scenarioScope } from "./screen-watch.ts";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import {
  FinalToolResult,
  API_TESTS_FOLDER,
  type ApiKey,
  type ForbiddenArea,
  type Block,
  type PlannedScenario,
  type ProposedTest,
  type TestCheck,
  type TestFinding,
  type TestPlan,
  type TestReference,
  type TestRunner,
  type TestTrial,
  type ToolDefinition,
  type Verdict,
} from "@open-qa-stack/domain";
import { moduleSyntax, redactText, scopedToolName, secretForms, type SpecLocator } from "@open-qa-stack/tools";
import type { Journal } from "../common/journal.ts";
import type { RepairedTest } from "./writer-prompt.ts";
import { DesignCursor, MAX_FAILED_RUNS, type ScenarioRun } from "./design-cursor.ts";
import { assertionAt, failurePageText, misplacedAtFailure, shownAtFailure } from "./failure-page.ts";
import { errorClass, failureHint } from "./run-failure.ts";
import { testBody } from "./test-body.ts";
import type { CreatedBlock, DesignedRun, DesignedTest, FailureCause, Quarantine, QualityReview, TestClassing, TestReview } from "./design-state.ts";
import { journalRefusals, maskedRefusals, refusalText, repeatedText, type Refusal } from "./refusal.ts";
import { GUIDED_REFUSALS, MAX_REFUSALS, RefusalStreak } from "./refusal-streak.ts";
import { apiTestErrors } from "./api-test-gates.ts";
import { staleWriteErrors, uniqueValues } from "./stale-writes.ts";
import { JOURNEY_LEVELS } from "./journey-levels.ts";
import { BlockProposals, blocksImported, type BlockFiles, type ProposedBlock } from "./block-proposals.ts";
import { WrittenFiles } from "./written-files.ts";
import { scenarioErrors } from "./scenario-gates.ts";
import { TO_COMPLETE } from "./api-skeleton.ts";
import { inventedValues, scenarioSheet, skeleton } from "./scenario-sheet.ts";
import { snapshotLines, type ScreenWatch } from "./screen-watch.ts";
import type { SourceWatch } from "./source-watch.ts";
import { fixturesFor, type FixturesFile } from "./test-fixtures.ts";
import {
  addressErrors,
  fileErrors,
  forbiddenErrors,
  heldVariables,
  importErrors,
  locatorsOf,
  secretValueErrors,
  variableErrors,
  type DeclaredSecret,
} from "./spec-rules.ts";

/** Name of the tool the designer closes a scenario with. */
export const PROPOSE_TOOL = "propose_test";
/** Name of the tool the designer runs the test of a scenario with. */
export const RUN_TOOL = "run_test";
/** The check that closes a scenario whose session ended before the agent closed it. */
export const SESSION_END = "SESSION-END";
/** The code of the check that asks about, then classes as a duplicate, a test that runs what the test of another scenario runs. */
export const TEST_DUPLICATE = "TEST-DUPLICATE";
/** The code of the warning that tells an agent what the coherence reviewer found in its test. */
export const TEST_COHERENCE = "TEST-COHERENCE";
/** The code of the warning that tells an agent what the reviewer of its code found in its test. */
export const TEST_QUALITY = "TEST-QUALITY";
/**
 * What the agent that wrote a test may change in it for a finding of an agent that reviewed it, and what it never does:
 * the skeleton stays as the harness wrote it, whatever a reviewer says.
 */
export const REVIEW_REPAIRS =
  "A finding is repaired in three ways only: add an assertion on what the application answered in this run, wrap the steps that restore the data in try and finally, or replace an identifier written in the test by the value an earlier call of the same test returned. Never move the comparison of a screen, rename a step, an attachment or a variable, or delete a line of the skeleton.";
/** The error of a comparison of a screen with its reference that found them different. */
const SCREEN_DIFFERS = /expect\(.*\)\.toHaveScreenshot\(/;
/** Longest error told to the agent for a test that did not pass. */
const MAX_TOLD_ERROR = 1500;

/** A test accepted, with its text. */
export interface AcceptedTest extends Omit<DesignedTest, "references"> {
  /** Text of the file. */
  readonly content: string;
  /** The references of its visual comparisons, made at its run, to write with it. */
  readonly references: readonly TestReference[];
}

/** What the tests are checked against. */
export interface ProposalRules {
  /** Absolute path of the test repository. */
  readonly repositoryRoot: string;
  /** The agent that reviews a test that passed against its scenario; no such review without it. */
  readonly coherence?: CoherenceJudge;
  /** The agent that reviews the quality of the code of a test that passed; no such review without it. */
  readonly quality?: QualityJudge;
  /** Folder of the applications, relative to the root of the test repository. */
  readonly appsDir: string;
  /** Folder of the tests, inside the folder of each application. */
  readonly testsDir: string;
  /**
   * Folder of the journeys across applications, relative to the root: the test of a scenario of the level
   * cross-application or end-to-end on screens goes there, under the application it starts in, and calls blocks; with the tests of that
   * application without it. A journey of APIs stays with the tests of the API it starts in.
   */
  readonly journeysDir?: string;
  /** The addresses no test may hold, as `declaredAddresses` gives them. */
  readonly addresses: readonly string[];
  /** What the people of the project forbid the agents in the environment, by application, as `forbiddenByApplication` gives it. */
  readonly forbidden?: Readonly<Record<string, readonly ForbiddenArea[]>>;
  /** The environment variables a run gives the tests, the only ones a test may read, as `runVariables` gives them. */
  readonly variables: readonly string[];
  /** The key the first API of each application asks of every call in the environment, by the identifier of the application: a test of the screens that calls it sends it. */
  readonly keys?: Readonly<Record<string, ApiKey>>;
  /** The values no test nor diagnosis may hold, masked in every refusal. */
  readonly secrets: readonly DeclaredSecret[];
  /** The check run on a test the harness found nothing to refuse in, if any. */
  readonly check?: TestCheck;
  /** Runs a test file against the application: every test is run before it is kept. */
  readonly runner: TestRunner;
  /** The packages a test may import, as `testPackages` gives them. */
  readonly packages: readonly string[];
  /** The file of the fixtures the tests of the repository share; a test imports Playwright itself without one. */
  readonly fixtures?: FixturesFile;
  /** The blocks of the test repository, which the sheet of a scenario tells of those of its applications; none by default. */
  readonly blocks?: readonly Block[];
  /** Folder of the blocks, inside the folder of each application; `blocks` by default. */
  readonly blocksDir?: string;
  /** Where the files of the blocks a test creates are written; files of their own by default, which nothing commits. */
  readonly blockFiles?: BlockFiles;
  /** Whether each step of a test ends with a screenshot attached to the report, as the charter may ask. */
  readonly screenshots: boolean;
  /** The clock of the dates a test is classed at. */
  readonly now: () => Date;
  /** The test each scenario repairs, by the identifier of the scenario: its test is written again in its file. */
  readonly repairs?: ReadonlyMap<string, RepairedTest>;
  /** Gives the identifier of a new test, written as its tag `@oqas-id-…`; a random UUID by default. */
  readonly newId?: () => string;
  /** The trials of the SQL that removes what a test creates, in the databases the agents may clean; none by default. */
  readonly cleanups?: CleanupTrials;
  /** Gives the post-script that runs a cleanup kept at the end of its test, and makes the test repository ready for it. */
  readonly postScript?: CleanupPostScript;
}

/** What the agent sees and reads in the session that writes the test of one scenario. */
export interface WritingSession {
  /** What the agent saw of the screens in this session, which a locator of its own must rely on. */
  readonly screens: ScreenWatch;
  /** What the agent read of the knowledge sources in this session, which may be a look at what a failed run did. */
  readonly reads: SourceWatch;
}

/** What the agent says of a test whose last run failed. */
interface Diagnosis {
  readonly cause: FailureCause;
  readonly evidence: string;
}

/** Why a journey that calls no block is refused, and what makes it pass. */
const JOURNEY_WITHOUT_BLOCKS =
  "a journey across applications is written with blocks, and this one calls none. Make each business action of an application a block of that application: import the blocks of the repository that do it, and give those it lacks in blocks of run_test.";

/**
 * The tests of the scenarios of an accepted plan, written one scenario at a time, in the order of the plan.
 *
 * @remarks
 * A cursor opens the first scenario of the plan not closed, and names the file of its test. Each scenario is
 * written in a session of its own, which `begin` binds to it: until then, and once the scenario is closed,
 * `run_test` and `propose_test` are refused with `SCENARIO-CLOSED`. `runSkeleton` then submits the skeleton of the
 * scenario as the agent would, so that its session starts from what that gave. `run_test`
 * takes the whole text of that file, checks it, and runs it against the application. A text is refused,
 * with every reason of the first tier that refuses it and its code:
 *
 * 0. the test a scenario repairs: its first text is the one the repository has, so that the agent sees how it fails;
 * 1. the repair: the scenario already failed three runs, this very text already failed, or the agent did
 *    not look at the application since the last failed run;
 * 2. the text: it does not parse as TypeScript, imports anything but the packages of the test repository or
 *    a relative path inside it, imports another test, writes a file, holds an address of the configuration
 *    or the value of a declared variable;
 * 3. the scenario: not one test, not the steps of the plan, a step that does nothing on the application, a planned text not asserted or asserted the
 *    other way round, an assertion that can only pass, a value typed that is none of the data, a locator that
 *    is none of the skeleton of the scenario and that no screen showed;
 * 4. the check given, when it finds something.
 *
 * Its blocks then pass their own gates, and a journey across applications that calls no block is refused with `JOURNEY-BLOCKS`.
 *
 * `propose_test` closes the scenario open with the text of its last run that gave a verdict: passed, it is
 * kept as passed; failed, it is kept unchanged, as failing, with the cause and the evidence the agent gives;
 * a cause other than `test` is refused for a run that stopped before any assertion, or whose assertion found
 * no element though the page at the failure showed, beside the fields, each text the step expects that it
 * looked for, and none the step expects gone. The agent is told, after a
 * failed run, what that page showed of those texts, and its lines count as lines the screens showed.
 * The verdict is the harness's, never the agent's. The calls run one at a time, each seeing the runs the
 * previous recorded. Every refusal is journaled with its code and told to the agent, every declared value
 * masked. From the third refusal of one reason since the test last ran, the agent is told only what the
 * gate would accept; the fifth closes the scenario: with the text of its last run that gave a verdict,
 * kept as it ended, a failing one with the cause `test`.
 *
 * No test is lost. A scenario closed before its test was made to end — by the fifth refusal with no run that
 * gave a verdict, by three runs without a verdict, or by `giveUp` when its session ended first — keeps a
 * file classed `unfinished`: the text of its last run, or the skeleton when none ran, with why it was closed
 * and what was tried. A text the gates refused is never kept: the test repository holds only files that pass
 * the compiler and the charter. Each test kept is classed, with the date, who
 * classed it and why.
 *
 * A test that passes and runs what the test of a scenario closed before runs — the same body by `testBody`,
 * whatever their titles and comments — is asked about once, in a result that is no refusal: the agent
 * checks it against its sheet. Closed again as it is, it is kept classed `duplicate`, with the test it
 * duplicates. Whether a test still does what its sheet says is otherwise a matter for a review, not for
 * this check.
 */
export class TestProposals {
  private readonly rules: ProposalRules;
  private readonly journal: Journal;
  private readonly kept: AcceptedTest[] = [];
  private readonly forms: readonly string[];
  private readonly cursor: DesignCursor;
  /** The session that writes the scenario open; none before `begin`, and once the scenario is closed. */
  private session: WritingSession | undefined;
  /** What the session of the scenario open is told of the run the harness made of its skeleton; none when it made none. */
  private skeletonRun: string | undefined;
  /** The codes that refused a call about the scenario open, in order. */
  private refusedCodes: string[] = [];
  /** The refusals of the calls about the scenario open since its test last ran. */
  private readonly streak = new RefusalStreak();
  /** The references a run made, by the text that ran. */
  private readonly references = new Map<string, readonly TestReference[]>();
  /** The scenarios whose repaired test was submitted as the repository has it, which a repair starts with. */
  private readonly runAsIs = new Set<string>();
  /** The identifier of the test of each scenario, by the identifier of the scenario: one for every text of it. */
  private readonly ids = new Map<string, string>();
  /** The calls that run or close a test, one after the other. */
  private queue: Promise<unknown> = Promise.resolve();
  /** The scenario whose test the agent was warned runs what another runs. */
  private warned: string | undefined;
  /** The scenario whose failure the agent was asked to confirm is not that of its test. */
  private doubted: string | undefined;
  /** The scenario whose test the agent was told the findings of the coherence reviewer about. */
  private challenged: string | undefined;
  /** The review of each text reviewed, so that a text proposed again is not reviewed again. */
  private readonly reviews = new Map<string, TestReview>();
  /** The review of the code of each text reviewed. */
  private readonly qualities = new Map<string, QualityReview>();
  /** The scenario the agent was asked to confirm it gives up. */
  private abandoning: string | undefined;
  /** The blocks the tests create. */
  private readonly created: BlockProposals;
  /** The scenarios whose agent proposed with its test the cleanup it tried last. */

  /**
   * @param rules - What the tests are checked against.
   * @param journal - Where refusals, runs and the scenarios closed are written.
   * @param plan - The accepted plan.
   */
  public constructor(rules: ProposalRules, journal: Journal, plan: TestPlan) {
    this.rules = rules;
    this.journal = journal;
    this.forms = rules.secrets.flatMap((secret) => secretForms(secret.value));
    this.cursor = new DesignCursor(
      plan,
      (scenario) => this.place(scenario),
      (scenario) => this.rules.repairs?.has(scenario.id) === true,
    );
    const { repositoryRoot: root, appsDir } = rules;
    const layout = { appsDir, blocksDir: rules.blocksDir ?? "blocks", journeysDir: rules.journeysDir ?? "journeys" };
    this.created = new BlockProposals(
      root,
      layout,
      rules.blockFiles ?? new WrittenFiles(root),
      (path, content) => this.blockTextErrors(path, content),
      rules.blocks ?? [],
    );
  }

  /** The blocks a test may import: those of the repository, then those the tests kept so far created. */
  public get blocks(): Block[] {
    return this.created.catalog;
  }

  /** The paths of the files of blocks of the repository the tests kept changed. */
  public get changedBlocks(): string[] {
    return this.created.changed;
  }

  /** Writes the blocks the tests kept created, and puts back the files of those they did not keep. */
  public async flushBlocks(): Promise<void> {
    await this.created.flush();
  }

  /**
   * The tests accepted so far.
   *
   * @returns A copy, in the order of the plan.
   */
  public get accepted(): AcceptedTest[] {
    return [...this.kept];
  }

  /**
   * The sheet of the first scenario not closed, which the session that writes it starts from.
   *
   * @returns The sheet; `undefined` once every scenario is closed.
   */
  public get sheet(): string | undefined {
    return this.cursor.scenario === undefined
      ? undefined
      : scenarioSheet(this.cursor, this.rules.screenshots, this.rules.fixtures, this.rules.keys, this.created.catalog, this.skeletonRun);
  }

  /**
   * The first scenario not closed, which the next session writes.
   *
   * @returns The scenario; `undefined` once every scenario is closed.
   */
  public get scenario(): PlannedScenario | undefined {
    return this.cursor.scenario;
  }

  /**
   * How many runs of the scenario open failed so far.
   *
   * @returns Their number, zero before any run.
   */
  public get failedSoFar(): number {
    return this.cursor.failedRuns;
  }

  /**
   * Whether a session is writing the scenario open.
   *
   * @returns `true` from `begin` until the scenario is closed.
   */
  public get writing(): boolean {
    return this.session !== undefined;
  }

  /**
   * Binds a session to the first scenario not closed: its test is written with what this session sees and reads.
   *
   * @param session - What the agent sees of the screens and reads of the sources in the session.
   */
  public begin(session: WritingSession): void {
    this.session = session;
    this.skeletonRun = undefined;
    this.refusedCodes = [];
    this.streak.reset();
    this.journal.record("info", `The scenario ${this.cursor.scenario!.id} was opened; its test is ${this.cursor.path}.`);
  }

  /**
   * Submits the skeleton of the scenario open as the agent would with `run_test`, before the agent is called: most first
   * submissions are that very text, and copying it costs requests and loses characters. The sheet then ends with what the
   * call answered — a refusal, a failure or a pass — in place of the line that names the first call.
   *
   * @remarks
   * The call is the one of the tool, and counts as the agent's own would: a run that fails is one of the failed runs the
   * scenario may have, its text may not run again unchanged, the agent looks before it runs another, and a refusal counts
   * towards those that close the scenario. The run did reach the application, and the runs kept with the test list it: a
   * count that left it out would tell the agent and the person two different stories. The journal says the harness made
   * the call.
   *
   * Four skeletons are not submitted, and their session starts as before: one of a test the repository has, which is run
   * as the repository has it; one that leaves a step to the agent, which does nothing there; one of a journey across
   * applications, which calls no block until the agent writes it with some; and one of a scenario that invents a value it
   * writes, which the sheet asks the agent to make unique to the run where the application keeps it so — the plan entered
   * that value already, and a run that entered it again would write for nothing.
   *
   * A call that throws, as a runner that stopped does, leaves the session to start as before too: the journal says it, and
   * the agent submits the skeleton itself.
   */
  public async runSkeleton(): Promise<void> {
    const { cursor } = this;
    const scenario = cursor.scenario!;
    if (cursor.repairing || this.isJourney(scenario) || inventedValues(scenario).length > 0) return;
    const content = skeleton(scenario, this.rules.screenshots, fixturesFor(cursor.path!, this.rules.fixtures), this.rules.keys);
    if (content.includes(TO_COMPLETE)) return;
    this.journal.record("info", `The harness submitted the skeleton of the test of ${scenario.id} to ${RUN_TOOL}, unchanged, before its agent was called.`);
    try {
      const answered = await this.serial(() => this.tryTest(content, []));
      this.skeletonRun = [
        `The harness already called ${RUN_TOOL} with this skeleton, unchanged, before you were called: that call counts as yours. Call ${RUN_TOOL} again, with the whole file, only once you changed the file; ${PROPOSE_TOOL} closes the scenario with the file that ran last. What ${RUN_TOOL} answered:`,
        // A refusal names no next call: the one of a scenario that has not run follows it. The first run of a scenario
        // is never its fifth refusal, the one that closes it.
        typeof answered === "string" ? answered : `${(answered as { error: string }).error}\n${cursor.next()}`,
      ].join("\n");
    } catch (error) {
      this.journal.record(
        "error",
        this.mask(`The call the harness made with the skeleton of the test of ${scenario.id} failed, and its agent submits it: ${(error as Error).message}`),
      );
    }
  }

  /**
   * Closes the scenario a session was writing when the session ended before the agent closed it: its test is
   * kept as passed when its last run passed, and as unfinished otherwise.
   *
   * @param check - The check that closes it, such as `SESSION_END`.
   */
  public giveUp(check: string): void {
    const open = { cursor: this.cursor, scenario: this.cursor.scenario!, path: this.cursor.path! };
    const last = open.cursor.runs.at(-1);
    if (last?.verdict === "passed") {
      const reason = "Its last run passed; its session ended before the agent closed the scenario.";
      this.keep(open, last, undefined, { class: "passed", origin: { by: "harness", check }, reason }, check);
      this.journal.record("info", `The scenario ${open.scenario.id} was closed by the harness (${check}): passed; its test is ${open.path}.`);
    } else this.unfinished(open, check, "Its session ended before the scenario was closed.");
    this.next(open.cursor, "");
  }

  /**
   * The tool the agent runs the test of the scenario open with.
   *
   * @returns The tool.
   */
  /**
   * The tool that tries the SQL that removes what the test of the scenario open creates.
   *
   * @returns It; `undefined` when no database may be cleaned.
   */
  public cleanupTool(): ToolDefinition | undefined {
    const cleanups = this.rules.cleanups;
    return cleanups?.offered === true ? cleanups.tool(() => (this.session === undefined ? undefined : this.cursor.scenario?.id)) : undefined;
  }

  public trialTool(): ToolDefinition {
    return {
      name: RUN_TOOL,
      description: `Checks the test of the open scenario against the plan, then runs it against the application with the real runner. Give the whole file: one test, one test.step per step of the plan, as in the skeleton. Returns the verdict, the error, the step that failed and what to look at. After a failed run you may fix a locator or a wait; the expected texts of the plan stay. A scenario has ${MAX_FAILED_RUNS} failed runs at most.`,
      parameters: {
        type: "object",
        properties: {
          content: { type: "string", minLength: 1, description: "The whole text of the file, in TypeScript." },
          blocks: {
            type: "array",
            description:
              'The block files the test creates, given again with each run: for a business action of an application the scenario acts on that no block of the sheet does. Each exported function is a block whose body returns its step, await test.step("<what it does>", async () => { … }), of a name and a title no other block has; the test imports it. A block acts and asserts nothing: the relay and the assertions of each step stay in the test, after its call. A test that repairs one the repository has may also give again, changed, a block file that test imports, under its name: every test that uses its blocks follows.',
            items: {
              type: "object",
              properties: {
                application: { type: "string", minLength: 1, description: "The application whose blocks folder the file goes to." },
                file: { type: "string", minLength: 1, description: "The name of the file, such as quote.ts." },
                content: { type: "string", minLength: 1, description: "The whole text of the file, in TypeScript." },
                reason: { type: "string", minLength: 1, description: "What no block of the sheet does, which this file does." },
              },
              required: ["application", "file", "content", "reason"],
              additionalProperties: false,
            },
          },
        },
        required: ["content"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const { content, blocks } = args as { content: string; blocks?: ProposedBlock[] };
        return this.serial(() => this.tryTest(content, blocks ?? []));
      },
    };
  }

  /**
   * The tool the agent closes the scenario open with.
   *
   * @returns The tool.
   */
  public tool(): ToolDefinition {
    return {
      name: PROPOSE_TOOL,
      description:
        "Closes the open scenario with the test of its last run. A test that passed is kept. A test that failed is kept as failing, with your diagnosis, for a person to decide; it is never changed to pass.",
      parameters: {
        type: "object",
        properties: {
          diagnosis: {
            type: "object",
            properties: {
              cause: {
                type: "string",
                enum: ["application", "plan", "test"],
                description:
                  "application: the run failed on an assertion, and the application does not do what the plan expects. plan: the run failed on an assertion, and an expected text of the plan is wrong. test: the test could not be made to work.",
              },
              evidence: { type: "string", minLength: 1, description: "What the run showed and what you checked: expected, received, the screen, the logs." },
            },
            required: ["cause", "evidence"],
            additionalProperties: false,
          },
          unfeasible: {
            type: "object",
            properties: {
              reason: {
                type: "string",
                minLength: 1,
                description: "Why no test can do what the scenario asks: what you tried, and what the application or the environment does not allow.",
              },
            },
            required: ["reason"],
            additionalProperties: false,
            description:
              "Gives the scenario up: no test can do what it asks, such as a step the application does not offer once you tried it. The scenario is kept without a test, with your reason, and the design goes on. Never for a test that passed, nor in place of a repair.",
          },
          ...(this.rules.cleanups?.offered === true
            ? {
                cleanup: {
                  type: "boolean",
                  description:
                    "Keeps with the test the cleanup you tried last with try_cleanup that touched rows and undid what the test wrote: it removes what the test creates.",
                },
              }
            : {}),
        },
        additionalProperties: false,
      },
      execute: async (args) =>
        this.serial(async () => {
          const { diagnosis, unfeasible, cleanup } = args as { diagnosis?: Diagnosis; unfeasible?: { reason: string }; cleanup?: boolean };
          if (cleanup === true && unfeasible === undefined) {
            const refused = await this.cleanupRefused();
            if (refused !== undefined) return refused;
          }
          return unfeasible === undefined ? this.propose(diagnosis) : this.giveUpScenario(unfeasible.reason);
        }),
    };
  }

  /**
   * The message that reminds an agent which stopped before every scenario was closed.
   *
   * @returns The reminder; `undefined` when no session is writing a scenario.
   */
  public reminder(): string | undefined {
    if (this.session === undefined) return undefined;
    const cursor = this.cursor;
    const scenario = cursor.scenario!;
    const last = cursor.runs.at(-1);
    const where = `Scenario ${cursor.rank} of ${cursor.plan.scenarios.length}, ${scenario.id}`;
    const state =
      last === undefined
        ? "its test has not run"
        : last.verdict === "passed"
          ? "its test passed and is not closed"
          : `its last run failed (${cursor.failedRuns} of ${MAX_FAILED_RUNS})`;
    this.journal.record("info", `The agent stopped before scenario ${scenario.id} was closed; it was reminded to go on.`);
    return `You stopped before the end. ${where}: ${state}.\n${cursor.next()}`;
  }

  /** Runs a call once the calls before it are done, whatever they gave. */
  private serial<T>(call: () => Promise<T>): Promise<T> {
    const done = this.queue.then(call);
    this.queue = done.catch(() => undefined);
    return done;
  }

  /** How many times the agent looked at an application: its screens and the logs or the code, or any source when it has no screens. */
  private looks(application: string): number {
    const { screens, reads } = this.session!;
    return screens.watches(application) ? screens.looks(application) + reads.looks() : reads.calls();
  }

  /** The paths of the files of blocks the test a scenario repairs imports, as the repository has it. */
  private async importedBlockFiles({ path, content }: RepairedTest): Promise<string[]> {
    return [...new Set((await blocksImported(path, content, this.created.catalog)).map((block) => block.path))];
  }

  /** Checks the test of the scenario open, runs it, and tells the agent what the run gave. */
  private async tryTest(submitted: string, blocks: readonly ProposedBlock[]): Promise<string | FinalToolResult | { error: string }> {
    const open = this.open();
    if ("error" in open) return open;
    const { cursor, scenario, path } = open;
    // The tags of a test are those of its scenario, whatever the agent wrote of them.
    const content = withTags(submitted, scenario, this.idOf(scenario));
    const what = `The test ${path} could not be run`;
    const repaired = this.rules.repairs?.get(scenario.id);
    const asIs = this.asIsErrors(scenario, repaired, content);
    if (asIs.length > 0) return this.refuse(what, asIs);
    const repair = this.repairErrors(cursor, scenario, content);
    if (repair.length > 0) return this.refuse(what, repair);
    // A test never runs SQL in a database that no trial kept: its run would write for real.
    const cleanup = CleanupPostScript.errors(content, this.rules.cleanups?.last(scenario.id)).map((message) => ({ code: "TEST-CLEANUP", message }));
    if (cleanup.length > 0) return this.refuse(what, cleanup);
    // The blocks the test creates are read with it, though they are written only once it passed its gates.
    const companions = blocks.map((block) => ({ path: this.created.pathOf(block), content: block.content }));
    const refusals = await this.checked(scenario, path, content, companions);
    if (refusals.length > 0) return this.refuse(what, refusals);
    const changeable = repaired === undefined ? [] : await this.importedBlockFiles(repaired);
    const created = await this.created.propose([scenario.application, ...(scenario.applications ?? [])], path, content, blocks, changeable);
    if (created.length > 0) return this.refuse(what, created);
    if (this.isJourney(scenario) && (await this.created.importedBy(path, content)).length === 0)
      return this.refuse(what, [{ code: "JOURNEY-BLOCKS", message: JOURNEY_WITHOUT_BLOCKS }]);
    const looks = this.looks(scenarioScope(scenario));
    const proposed = { path, content, ...(repaired === undefined ? {} : { replaces: true as const }) };
    // The rows of the databases a cleanup may be tried on are counted before the first run, which writes in them.
    if (scenario.effect !== "read") await this.rules.cleanups?.before(scenario.id);
    const first = await this.rules.runner.run(proposed);
    // A test that writes is run again once it passed: it must not rely on the data its own run changed. A visual test is not: its
    // trial already ran it twice, to make its references, then against them.
    const again = scenario.effect === "write" && first.error === undefined && verdictOf(first) === "passed" ? await this.rules.runner.run(proposed) : undefined;
    const replayed = again !== undefined && (again.error !== undefined || verdictOf(again) !== "passed");
    const trial = replayed ? again : first;
    this.streak.reset();
    // A screen that differs from the reference the same trial made of it changed from one run to the next.
    const unstable =
      scenario.kind === "visual" &&
      (trial.references ?? []).length > 0 &&
      trial.tests.some((test) => test.verdict !== "passed" && SCREEN_DIFFERS.test(test.reason));
    const twice = [
      ...(replayed
        ? [
            `The test passed, then failed when it was run again right after: it relies on data its own run changed. Enter data of its own, such as a made-up value no other run uses, or add a last step that puts back what the test changed, then call ${RUN_TOOL}.`,
          ]
        : []),
      ...(unstable
        ? [
            `The run made the reference of the screen, then the screen differed from it when the test was run again right after: something on it changes from one run to the next. Look at the page at that step, find the zone that changes, and add it to mask with a locator of a snapshot, as precise as can be — the element, not the whole table or page — then call ${RUN_TOOL}. Never raise the tolerance.`,
          ]
        : []),
    ];
    if (replayed) this.journal.record("info", `The test ${path} writes data, and failed when it was run again after it passed.`);
    if (unstable) this.journal.record("info", `The test ${path} compares a screen, which differed from the reference its run had just made of it.`);
    if (trial.error !== undefined) {
      cursor.record(scenario.id, { content, startedAt: trial.startedAt, looks });
      this.journal.record("error", this.mask(`The test ${path} could not run: ${trial.error}`));
      return this.mask([...twice, `Run of the file: it could not run: ${trial.error}`, this.failedRuns(cursor, scenario), cursor.next()].join("\n"));
    }
    const verdict = verdictOf(trial);
    const failed = trial.tests.find((test) => test.verdict !== "passed");
    // The page at the failure is one the screens showed: a test may find an element of it.
    const page = failed?.page === undefined ? undefined : snapshotLines(failed.page);
    if (page !== undefined) this.session!.screens.recordPage(scenarioScope(scenario), page);
    const failure =
      failed === undefined
        ? {}
        : {
            errorClass: errorClass(failed.reason),
            ...(failed.failedStep === undefined ? {} : { failedStep: failed.failedStep }),
            ...(page === undefined ? {} : { page, reason: failed.reason }),
          };
    cursor.record(scenario.id, { content, verdict, ...failure, startedAt: trial.startedAt, looks });
    this.references.set(content, trial.references ?? []);
    this.journal.record("info", `The test ${path} was run: ${verdict}.`);
    const shown = page === undefined ? [] : failurePageText(shownAtFailure(scenario, failed!.failedStep, page));
    const told =
      failed === undefined
        ? []
        : [
            ...(page !== undefined && signedOut(page, content) ? [SIGNED_OUT] : []),
            this.mask(failureHint(failed.reason, scenario.application)),
            ...shown.map((line) => this.mask(line)),
            this.failedRuns(cursor, scenario),
          ];
    return [...twice, this.described(trial), ...told, cursor.next()].join("\n");
  }

  /** What the repair contract refuses in a run: a scenario out of runs, a text that already failed, a run again without a look. */
  /**
   * Why the test a scenario repairs cannot be submitted yet: it is first submitted as the repository has it, so that the agent
   * sees how it fails before it changes it. The rule holds for the first submission only, whatever that gave.
   */
  /** The identifier of the test of a scenario: the one the test it repairs bears, or a new one, the same for each of its texts. */
  private idOf(scenario: PlannedScenario): string {
    const known = this.ids.get(scenario.id);
    if (known !== undefined) return known;
    const repaired = this.rules.repairs?.get(scenario.id);
    const id = (repaired === undefined ? undefined : borneId(repaired.content)) ?? (this.rules.newId ?? randomUUID)();
    this.ids.set(scenario.id, id);
    return id;
  }

  private asIsErrors(scenario: PlannedScenario, repaired: RepairedTest | undefined, content: string): Refusal[] {
    if (repaired === undefined || this.runAsIs.has(scenario.id)) return [];
    // An agent seldom writes back the blanks that end a file.
    if (content.trimEnd() === withTags(repaired.content, scenario, this.idOf(scenario)).trimEnd()) {
      this.runAsIs.add(scenario.id);
      return [];
    }
    return [
      {
        code: "REPAIR-AS-IS",
        message: `the test this scenario repairs has not run as the repository has it. Call ${RUN_TOOL} first with its text unchanged, as the request gives it, to see how it fails; then fix what the failure names, and keep every check the scenario asks for.`,
      },
    ];
  }

  private repairErrors(cursor: DesignCursor, scenario: PlannedScenario, content: string): Refusal[] {
    const refusals: Refusal[] = [];
    const failed = cursor.failedRuns;
    if (failed >= MAX_FAILED_RUNS) {
      refusals.push({
        code: "TEST-STOP",
        message: `scenario ${scenario.id} failed ${failed} runs. Do not run it again. Call ${PROPOSE_TOOL} with diagnosis: the cause, and what the last run showed. The test is kept as failing, for a person to decide.`,
      });
    }
    if (cursor.runs.some((run) => run.content === content && run.verdict !== "passed")) {
      refusals.push({
        code: "TEST-SAME",
        message: `this text already failed, and nothing changed. Fix the locator or the wait the error names; when the application is at fault, call ${PROPOSE_TOOL} with diagnosis; when nothing in the test can get past the failure, call ${PROPOSE_TOOL} with unfeasible and say why.`,
      });
    }
    const last = cursor.runs.at(-1);
    if (last !== undefined && last.verdict !== "passed" && this.looks(scenarioScope(scenario)) === last.looks) {
      const look = this.lookAdvice(scenario, last);
      if (look !== undefined) refusals.push({ code: "TEST-LOOK", message: `look before you run again. ${look}` });
    }
    return refusals;
  }

  /** How to look at what a failed run did, with the tools the agent has; none when it has no tool to look with. */
  private lookAdvice(scenario: PlannedScenario, last: ScenarioRun): string | undefined {
    const { screens, reads } = this.session!;
    const step = last.failedStep === undefined ? "" : ` (${JSON.stringify(last.failedStep)})`;
    const logs = reads.firstTools("logs").map((tool) => `read the logs since ${last.startedAt} with ${tool}`);
    if (screens.watches(scenarioScope(scenario)))
      return [`Take ${scopedToolName(scenario.application, "snapshot")} at the step that failed${step}`, ...logs].join(", or ") + ".";
    const inspections = [...logs, ...reads.firstTools("source-code").map((tool) => `read the source code with ${tool}`)];
    if (inspections.length > 0) return `${capitalised(inspections.join(", or "))}, at the step that failed${step}.`;
    // Without screens, logs nor code, what a source holds is all there is to check the run against.
    const cited = [...new Set(scenario.sources.flatMap(({ source }) => reads.firstTool(source) ?? []))];
    const tools = cited.length === 0 ? reads.firstTools() : cited;
    return tools.length === 0 ? undefined : `Read what a source tells of the step that failed${step}, with ${tools.join(" or ")}.`;
  }

  /** The line that counts the failed runs of a scenario. */
  private failedRuns(cursor: DesignCursor, scenario: PlannedScenario): string {
    return `Failed runs of ${scenario.id}: ${cursor.failedRuns} of ${MAX_FAILED_RUNS}.`;
  }

  /**
   * Closes the scenario open without a test: the agent that writes it says no test can do what it asks. It is
   * asked once to confirm, since the scenario then has no test, and never heard for a test that passed. The
   * scenario is kept in the state with the reason, and counts as one the plan accounts for.
   */
  private giveUpScenario(reason: string): string | FinalToolResult | { error: string } {
    const open = this.open();
    if ("error" in open) return open;
    const { cursor, scenario } = open;
    const what = `The scenario ${scenario.id} could not be given up`;
    if (cursor.runs.findLast(judged)?.verdict === "passed")
      return this.refuse(what, [
        { code: "PROPOSE-UNFEASIBLE", message: `the test of scenario ${scenario.id} passed. Close it with ${PROPOSE_TOOL}, without unfeasible.` },
      ]);
    const held = heldVariables(reason, this.rules.secrets);
    if (held.length > 0)
      return this.refuse(
        what,
        held.map((variable) => ({ code: "PROPOSE-SECRET", message: `the reason holds the value of ${variable}. Leave it out.` })),
      );
    if (this.abandoning !== scenario.id) {
      this.abandoning = scenario.id;
      this.journal.record("info", `The harness asked the agent to confirm that no test can do what the scenario ${scenario.id} asks.`);
      return `Warning (PROPOSE-UNFEASIBLE): giving up leaves scenario ${scenario.id} without a test. If a repair is possible — another locator, a wait, a value of its data — do it with ${RUN_TOOL}. If the application or the environment does not let a test do what the scenario asks, call ${PROPOSE_TOOL} again the same way: that confirms it.`;
    }
    this.setAside(open, { class: "unfeasible", origin: { by: "agent", role: "writer" }, reason }, "PROPOSE-UNFEASIBLE");
    this.journal.record("info", this.mask(`The scenario ${scenario.id} was given up by the agent that writes it: ${reason}`));
    return this.next(cursor, `Scenario ${scenario.id} closed without a test: no test can do what it asks, as you said.`);
  }

  /** Closes the scenario open with the text of its last run that gave a verdict. */
  private async propose(diagnosis: Diagnosis | undefined): Promise<string | FinalToolResult | { error: string }> {
    const open = this.open();
    if ("error" in open) return open;
    const { cursor, scenario } = open;
    const last = cursor.runs.at(-1);
    const what = `The scenario ${scenario.id} could not be closed`;
    const left = cursor.failedRuns < MAX_FAILED_RUNS;
    if (last === undefined) return this.refuse(what, [{ code: "PROPOSE-RUN", message: `scenario ${scenario.id} has not run. Call ${RUN_TOOL} first.` }]);
    if (!judged(last) && left)
      return this.refuse(what, [{ code: "PROPOSE-RUN", message: `scenario ${scenario.id} has not run to a verdict. Call ${RUN_TOOL} first.` }]);
    const ended = cursor.runs.findLast(judged);
    if (ended === undefined) {
      this.unfinished(open, "TEST-STOP", `None of its ${MAX_FAILED_RUNS} runs gave a verdict.`);
      return this.next(cursor, `Scenario ${scenario.id} closed, its test kept as unfinished: none of its runs gave a verdict.`);
    }
    let quarantine: Quarantine | undefined;
    if (ended.verdict === "failed") {
      if (diagnosis === undefined)
        return this.refuse(what, [
          {
            code: "PROPOSE-DIAG",
            message: `the last run of scenario ${scenario.id} failed. Repair it with ${RUN_TOOL} (failed runs: ${cursor.failedRuns} of ${MAX_FAILED_RUNS}), or give diagnosis: the cause and what the run showed.`,
          },
        ]);
      const refusals: Refusal[] = [];
      if (diagnosis.cause === "test" && left)
        refusals.push({
          code: "PROPOSE-EARLY",
          message: `failed runs: ${cursor.failedRuns} of ${MAX_FAILED_RUNS}. Try a repair with ${RUN_TOOL} before giving up on the test itself; when nothing in the test can get past the failure, call ${PROPOSE_TOOL} with unfeasible and say why.`,
        });
      if (diagnosis.cause !== "test" && ended.errorClass !== "assertion") {
        const step = ended.failedStep === undefined ? "" : ` at step ${JSON.stringify(ended.failedStep)}`;
        refusals.push({
          code: "PROPOSE-CAUSE",
          message: `cause "${diagnosis.cause}" does not fit: the run failed on ${ended.errorClass}${step}, before any check of the application. Fix the locator, or give cause "test".`,
        });
      }
      const misplaced = ended.page === undefined ? [] : misplacedAtFailure(scenario, ended.failedStep, ended.page, ended.reason!);
      if (diagnosis.cause !== "test" && misplaced.length > 0) {
        const where = misplaced.map(({ text, lines }) => `"${text}" in ${lines[0]}`).join(", ");
        refusals.push({
          code: "PROPOSE-CAUSE",
          message: `cause "${diagnosis.cause}" does not fit: at the failure of step ${JSON.stringify(ended.failedStep)}, the assertion found no element, and the page showed what it looked for (${where}). The application shows it, and the assertion looks for it in another element: point it at that element with ${RUN_TOOL}, such as ${assertionAt(misplaced[0]!)} Once no run is left, give cause "test".`,
        });
      }
      refusals.push(
        ...heldVariables(diagnosis.evidence, this.rules.secrets).map((variable) => ({
          code: "PROPOSE-SECRET",
          message: `the diagnosis holds the value of ${variable}. Leave it out; a test reads it with process.env.${variable}.`,
        })),
      );
      if (refusals.length > 0) return this.refuse(what, refusals);
      // The plan was accepted on what the application showed: a test that fails where the plan succeeded is asked about once.
      if (diagnosis.cause !== "test" && left && this.doubted !== scenario.id) {
        this.doubted = scenario.id;
        this.journal.record(
          "info",
          `The harness asked the agent to confirm that the test of ${scenario.id} fails because of the ${diagnosis.cause}, with runs left.`,
        );
        return this.refuse(what, [
          {
            code: "PROPOSE-CONFIRM",
            message: `the run failed, and the plan was accepted on what the application showed when its steps were done on the screens. Before the ${diagnosis.cause} is held to be the cause, compare the test with the plan: does each step do the actions the plan gives it, with the values of its data? If it does not, repair the test with ${RUN_TOOL} (failed runs: ${cursor.failedRuns} of ${MAX_FAILED_RUNS}). If it does and the application answers otherwise, call ${PROPOSE_TOOL} again with the same diagnosis: that confirms it.`,
          },
        ]);
      }
      quarantine = quarantineOf(diagnosis.cause, diagnosis.evidence, ended);
    }
    // A test that passes and runs what the test of another scenario runs is asked about once: the agent may have taken out what told them apart.
    const same = quarantine === undefined ? this.sameAs(ended.content) : undefined;
    if (same !== undefined && this.warned !== scenario.id) {
      this.warned = scenario.id;
      this.journal.record("info", `The harness warned the agent that the test of ${scenario.id} runs the same actions and the same assertions as ${same}.`);
      return `Warning (${TEST_DUPLICATE}): the test of scenario ${scenario.id} runs the same actions and the same assertions as ${same}, the test of another scenario. Is it still the test of its sheet? Check it against the steps and the expected texts of the sheet, put back what was taken out of it, and run it again with ${RUN_TOOL}. If the sheet gives this very test, call ${PROPOSE_TOOL} again as it is: it is then kept as a duplicate of ${same}.`;
    }
    // A test that passed is read against its scenario by an agent of its own: what it finds is told once, then kept with the test.
    const read = quarantine === undefined && same === undefined;
    // One review after the other: each is a session of its own, and the lines of their turns never mix in the trace, which names
    // no reviewer — who speaks is read from the request before its lines.
    const review = read ? await this.reviewed(scenario, ended.content) : undefined;
    const quality = read ? await this.qualified(scenario, ended.content) : undefined;
    const incoherent = review?.findings ?? [];
    // What its plan fixed is kept for a person: the agent that wrote the test is told only what it can repair.
    const repairable = (quality?.findings ?? []).filter((finding) => finding.concerns === "test");
    if (incoherent.length + repairable.length > 0 && this.challenged !== scenario.id) {
      this.challenged = scenario.id;
      const coherence = incoherent.map((finding) => `${finding.where}: ${finding.what}`);
      const code = repairable.map((finding) => `${finding.where}${finding.rule === undefined ? "" : ` (${finding.rule})`}: ${finding.what}`);
      if (coherence.length > 0)
        this.journal.record("info", this.mask(`The coherence reviewer found fault with the test of ${scenario.id}: ${coherence.join(" ")}`));
      if (code.length > 0) this.journal.record("info", this.mask(`The code reviewer found fault with the test of ${scenario.id}: ${code.join(" ")}`));
      return this.mask(
        [
          ...(coherence.length === 0
            ? []
            : [
                `Warning (${TEST_COHERENCE}): another agent read the test of scenario ${scenario.id} against its sheet, and says it does not do or verify all of it:`,
                ...coherence.map((line) => `- ${line}`),
              ]),
          ...(code.length === 0
            ? []
            : [
                `Warning (${TEST_QUALITY}): another agent read the code of the test of scenario ${scenario.id}, and found:`,
                ...code.map((line) => `- ${line}`),
              ]),
          `${coherence.length === 0 ? "" : "Check each against the sheet. "}${REVIEW_REPAIRS} Where a finding is right and repaired so, change the test and run it again with ${RUN_TOOL}. Otherwise call ${PROPOSE_TOOL} again with the test unchanged: it is kept, with these findings, for a person to decide.`,
        ].join("\n"),
      );
    }
    const classing: Classed =
      same !== undefined
        ? {
            class: "duplicate",
            origin: { by: "harness", check: TEST_DUPLICATE },
            reason: `It runs the same actions and the same assertions as ${same}; the agent that wrote it kept it so once warned.`,
          }
        : quarantine === undefined
          ? { class: "passed", origin: { by: "harness", check: RUN_TOOL }, reason: "Its last run passed." }
          : { class: `failing-${quarantine.cause}`, origin: { by: "agent", role: "writer" }, reason: quarantine.evidence };
    const outcome = this.keep(open, ended, quarantine, classing, undefined, same, {
      ...(review === undefined ? {} : { review }),
      ...(quality === undefined ? {} : { quality }),
    });
    this.journal.record("info", `The scenario ${scenario.id} was closed: ${outcome}; its test is ${open.path}.`);
    return this.next(cursor, `Scenario ${scenario.id} closed: ${outcome}.`);
  }

  /**
   * The review of a text against its scenario, asked once for each text: none without a reviewer, and none
   * when the review failed, which the journal says — the design goes on without it.
   */
  private async reviewed(scenario: PlannedScenario, content: string): Promise<TestReview | undefined> {
    const { coherence } = this.rules;
    if (coherence === undefined) return undefined;
    const known = this.reviews.get(content);
    if (known !== undefined) return known;
    try {
      const review = { at: this.rules.now().toISOString(), findings: await coherence.judge(scenario, content) };
      this.reviews.set(content, review);
      return review;
    } catch (error) {
      this.journal.record(
        "error",
        `The review of the test of ${scenario.id} for coherence failed, and the test goes on without it: ${(error as Error).message}`,
      );
      return undefined;
    }
  }

  /**
   * The review of the code of a text, asked once for each text: none without a reviewer, and none when the
   * review failed, which the journal says — the design goes on without it.
   */
  private async qualified(scenario: PlannedScenario, content: string): Promise<QualityReview | undefined> {
    const { quality } = this.rules;
    if (quality === undefined) return undefined;
    const known = this.qualities.get(content);
    if (known !== undefined) return known;
    try {
      const review = { at: this.rules.now().toISOString(), findings: await quality.judge(content) };
      this.qualities.set(content, review);
      return review;
    } catch (error) {
      this.journal.record("error", `The review of the code of the test of ${scenario.id} failed, and the test goes on without it: ${(error as Error).message}`);
      return undefined;
    }
  }

  /** The path of the test kept before, passed or failing because of the application, that runs what a text runs, whatever their titles and comments; none when it runs something of its own. */
  private sameAs(content: string): string | undefined {
    const body = testBody(content);
    const stands = (test: AcceptedTest) => ["passed", "failing-application"].includes(test.classes.at(-1)!.class);
    return this.kept.find((test) => stands(test) && testBody(test.content) === body)?.path;
  }

  /** Keeps the test of the scenario open with the text of one of its runs, classed, and says how it ended. */
  private keep(
    open: Open,
    run: ScenarioRun,
    quarantine: Quarantine | undefined,
    classing: Classed,
    closedBy?: string,
    duplicates?: string,
    reviews: Pick<DesignedTest, "review" | "quality"> = {},
  ): string {
    this.kept.push({
      path: open.path,
      scenario: open.scenario.id,
      verdict: run.verdict!,
      classes: [{ at: this.rules.now().toISOString(), ...classing }],
      runs: runsOf(open.cursor),
      ...(quarantine === undefined ? {} : { quarantine }),
      ...(closedBy === undefined ? {} : { closedBy }),
      ...(duplicates === undefined ? {} : { duplicates }),
      ...reviews,
      ...this.cleanupOf(open.scenario.id, run.content),
      ...this.createdBy(run.content),
      content: run.content,
      references: this.references.get(run.content)!,
    });
    if (duplicates !== undefined) return `kept as a duplicate of ${duplicates}, and left out of the tests run`;
    return quarantine === undefined ? "passed" : `failing (${quarantine.cause}), kept for a person to decide`;
  }

  /**
   * A refusal when the test of the scenario open does not run the cleanup it tried last at its end: it tried none that
   * undid what the test wrote, or its last run did not run it, whose post-script is then given, the file it imports and
   * its packages added to the test repository.
   */
  private async cleanupRefused(): Promise<string | FinalToolResult | { error: string } | undefined> {
    const open = this.open();
    if ("error" in open) return open;
    const { scenario, cursor, path } = open;
    const what = `The scenario ${scenario.id} could not be closed`;
    const cleanup = this.rules.cleanups?.last(scenario.id);
    if (cleanup === undefined)
      return this.refuse(what, [
        {
          code: "PROPOSE-CLEANUP",
          message: `scenario ${scenario.id} tried no cleanup that touched a row and undid what its test wrote. Run the test, try its cleanup with try_cleanup, then call ${PROPOSE_TOOL} with cleanup; or call it without cleanup.`,
        },
      ]);
    if (CleanupPostScript.runs(cursor.runs.at(-1)?.content ?? "", cleanup)) return undefined;
    const failed = await this.rules.postScript?.ready();
    if (failed !== undefined) return this.refuse(what, [{ code: "PROPOSE-CLEANUP", message: failed }]);
    return this.refuse(what, [
      {
        code: "PROPOSE-CLEANUP",
        message: `the test does not run its cleanup at its end. Add this post-script to ${path}, after its imports and its test, then run it again with ${RUN_TOOL}: it then removes, for real, what the test created. Then call ${PROPOSE_TOOL} with cleanup again.\n${CleanupPostScript.text(path, cleanup)}`,
      },
    ]);
  }

  /** The cleanup kept with the test of a scenario: the one it tried last, when the test runs it. */
  private cleanupOf(scenario: string, content: string): Pick<DesignedTest, "cleanup"> {
    const cleanup = this.rules.cleanups?.last(scenario);
    return cleanup === undefined || !CleanupPostScript.runs(content, cleanup) ? {} : { cleanup };
  }

  /**
   * Keeps the test of the scenario open as unfinished: the text of its last run, or the skeleton when none
   * ran, with why the scenario is closed and what was tried.
   */
  private unfinished(open: Open, check: string, why: string): void {
    const runs = runsOf(open.cursor);
    const refused = [...new Set(this.refusedCodes)].map((code) => `${code} ×${this.refusedCodes.filter((other) => other === code).length}`);
    const tried = [
      runs.length === 0 ? "no run" : `${runs.length} ${runs.length === 1 ? "run" : "runs"} (${runs.map(runText).join(", ")})`,
      refused.length === 0 ? "no refusal" : `refusals: ${refused.join(", ")}`,
    ].join("; ");
    this.setAside(open, { class: "unfinished", origin: { by: "harness", check }, reason: `${why} Tried: ${tried}.` }, check);
    this.journal.record("error", `The scenario ${open.scenario.id} was closed by the harness (${check}): its test is kept as unfinished: ${open.path}.`);
  }

  /**
   * Keeps the text of the last run of a scenario closed without a test that counts, or its skeleton when none ran, classed as
   * given, with its runs: a text the gates refused never reaches the test repository. A repair that did not pass keeps the test
   * as the repository has it: what the agent tried is in its runs, not in the file.
   */
  private setAside(open: Open, classing: Omit<Classed, "at">, closedBy: string): void {
    const content =
      this.rules.repairs?.get(open.scenario.id)?.content ??
      open.cursor.runs.at(-1)?.content ??
      withTags(
        skeleton(open.scenario, this.rules.screenshots, fixturesFor(open.path, this.rules.fixtures), this.rules.keys),
        open.scenario,
        this.idOf(open.scenario),
      );
    const ran = open.cursor.runs.findLast((run) => run.content === content && judged(run));
    this.kept.push({
      path: open.path,
      scenario: open.scenario.id,
      verdict: ran?.verdict ?? "not_run",
      classes: [{ at: this.rules.now().toISOString(), ...classing }],
      runs: runsOf(open.cursor),
      closedBy,
      ...this.createdBy(this.rules.repairs?.has(open.scenario.id) === true ? undefined : content),
      content,
      references: this.references.get(content) ?? [],
    });
  }

  /** The blocks the text kept of a scenario created, which are kept with it; the others its runs gave are put back. */
  private createdBy(content: string | undefined): { createdBlocks?: readonly CreatedBlock[] } {
    const created = this.created.settle(content);
    return created.length === 0 ? {} : { createdBlocks: created };
  }

  /** What the gates refuse in the text of a block file, as in that of a test: a secret, an address, a variable, a file written, an import. */
  private async blockTextErrors(path: string, content: string): Promise<string[]> {
    const { repositoryRoot, addresses, variables, secrets, packages } = this.rules;
    const held = secretValueErrors(content, secrets);
    if (held.length > 0) return held;
    const syntax = await moduleSyntax(content);
    const imports = syntax.ok ? importErrors(syntax.imports, join(repositoryRoot, path), repositoryRoot, packages) : [];
    return [...imports, ...fileErrors(content), ...addressErrors(content, addresses), ...variableErrors(content, variables)];
  }

  /** Closes the scenario open, whose session is over: the call that closed it ends the turn. */
  private next(cursor: DesignCursor, closed: string): FinalToolResult {
    cursor.close();
    this.session = undefined;
    return new FinalToolResult(closed);
  }

  /** The scenario a session is writing and the file of its test, or why there is none. */
  private open(): Open | { error: string } {
    if (this.session === undefined)
      return {
        error: refusalText([{ code: "SCENARIO-CLOSED", message: "the scenario of this session is closed. Answer with one sentence; call no more tools." }]),
      };
    return { cursor: this.cursor, scenario: this.cursor.scenario!, path: this.cursor.path! };
  }

  /**
   * The file of the test of a scenario: named after it, in the folder of the tests of its application — or, for a journey across
   * applications, in the folder of the journeys under the application it starts in —, under its domain then its functionality, with
   * a number when that path is taken; the file of the test it repairs, for a scenario that repairs one.
   */
  private place(scenario: PlannedScenario): string {
    const repaired = this.rules.repairs?.get(scenario.id);
    if (repaired !== undefined) return repaired.path;
    const taken = (path: string) => this.kept.some((test) => test.path === path) || existsSync(join(this.rules.repositoryRoot, path));
    const { journeysDir } = this.rules;
    const journey = this.isJourney(scenario);
    const name = (rank: number) =>
      posix.join(
        ...(journey ? [journeysDir!, scenario.application] : [this.rules.appsDir, scenario.application, this.rules.testsDir]),
        // The tests of an API are a Playwright project of their own, which opens no browser.
        ...(scenario.kind === "api" ? [API_TESTS_FOLDER] : []),
        scenario.domain,
        scenario.feature,
        `${scenario.id}${rank === 1 ? "" : `-${rank}`}.spec.ts`,
      );
    let rank = 1;
    while (taken(name(rank))) rank += 1;
    return name(rank);
  }

  /**
   * Whether the test of a scenario is a journey across applications on their screens: one of the levels of the journeys,
   * where a project runs their folder. A journey of APIs stays with the tests of the API it starts in, which its project
   * calls with its headers.
   */
  private isJourney(scenario: PlannedScenario): boolean {
    return this.rules.journeysDir !== undefined && JOURNEY_LEVELS.has(scenario.level) && scenario.kind !== "api";
  }

  /** What the gates refuse in the text of a test, read beside the files it is given with, by tier: the first tier that refuses gives all its reasons. */
  private async checked(scenario: PlannedScenario, path: string, content: string, companions: NonNullable<ProposedTest["companions"]>): Promise<Refusal[]> {
    const { repositoryRoot, addresses, variables, secrets, check } = this.rules;
    const { screens } = this.session!;
    const fixtures = fixturesFor(path, this.rules.fixtures);
    // A secret is refused before the text is read: what a later refusal quotes of the text is cut, and a secret cut is masked by nothing.
    const held = secretValueErrors(content, secrets);
    if (held.length > 0) return held.map((message) => ({ code: "TEST-SECRET", message }));
    const syntax = await moduleSyntax(content);
    if (!syntax.ok) return [{ code: "TEST-SYNTAX", message: `The test does not parse as TypeScript: ${syntax.error}.` }];
    const coded = (code: string, messages: readonly string[]) => messages.map((message) => ({ code, message }));
    const written = [
      ...coded(
        "TEST-IMPORT",
        importErrors(syntax.imports, join(repositoryRoot, path), repositoryRoot, this.rules.packages, this.rules.fixtures && fixtures.module),
      ),
      ...coded("TEST-FILE", fileErrors(content)),
      ...coded("TEST-ADDRESS", addressErrors(content, addresses)),
      ...coded("TEST-VARIABLE", variableErrors(content, variables)),
    ];
    if (written.length > 0) return written;
    const { outline } = syntax;
    const forbidden = [scenario.application, ...(scenario.applications ?? [])].flatMap((application) => this.rules.forbidden?.[application] ?? []);
    const trespassed = coded("TEST-FORBIDDEN", forbiddenErrors(content, outline.locators, forbidden));
    if (trespassed.length > 0) return trespassed;
    const sheet = skeleton(scenario, this.rules.screenshots, fixtures, this.rules.keys);
    // A locator of the skeleton comes from the plan: the screens of its exploration showed it.
    const given = await locatorsOf(sheet);
    const own = outline.locators.filter((locator) => !given.some((planned) => planned.role === locator.role && planned.text === locator.text));
    const unseen = screens.unseen(scenarioScope(scenario), own);
    const located = unseen.length === 0 ? [] : [this.unseenRefusal(scenarioScope(scenario), unseen)];
    const help = { skeleton: sheet, codes: screens.codes(scenarioScope(scenario)) };
    const api = scenario.kind === "api" ? apiTestErrors(outline, content, scenario) : [];
    const planned = [...scenarioErrors(outline, scenario, help, uniqueValues(content)), ...staleWriteErrors(outline, content, scenario), ...located, ...api];
    if (planned.length > 0) return planned;
    return check === undefined ? [] : coded("TEST-CHECK", (await check.check({ path, content, companions })).map(findingText));
  }

  /** The refusal of locators no screen showed: them, and the closest elements the agent saw, which are what the gate would accept. */
  private unseenRefusal(application: string, unseen: readonly SpecLocator[]): Refusal {
    const nearest = this.session!.screens.nearest(application, unseen);
    const closest = nearest.length === 0 ? [] : ["Closest elements you saw:", ...nearest];
    const message = [
      `no screen you looked at showed ${unseen.map((locator) => locator.code).join(", ")}.`,
      ...closest,
      `Copy a locator as given, or take ${scopedToolName(application, "snapshot")} at that step.`,
    ].join("\n");
    return {
      code: "TEST-LOCATOR",
      message,
      ...(nearest.length === 0 ? {} : { remedy: ["Copy the locator of one of these elements, as given:", ...nearest].join("\n") }),
    };
  }

  /**
   * Refuses a call about the scenario open, and counts it: from the third refusal of one reason the agent
   * is told only what the gate would accept, and the fifth closes the scenario, with the test of its last
   * run that gave a verdict, or without a test when none did.
   */
  private refuse(what: string, refusals: readonly Refusal[]): string | FinalToolResult | { error: string } {
    const masked = maskedRefusals(refusals, (text) => this.mask(text));
    journalRefusals(this.journal, what, masked);
    this.refusedCodes.push(...new Set(masked.map((refusal) => refusal.code)));
    this.streak.record(masked);
    const { code, times } = this.streak.repeated(masked);
    if (times < GUIDED_REFUSALS) return { error: refusalText(masked) };
    if (times < MAX_REFUSALS) return { error: repeatedText(code, times, masked) };
    const open = { cursor: this.cursor, scenario: this.cursor.scenario!, path: this.cursor.path! };
    const closing = `closed by the harness after ${MAX_REFUSALS} refusals for ${code}`;
    const ended = open.cursor.runs.findLast(judged);
    if (ended === undefined) {
      this.unfinished(open, code, `The harness closed the scenario after ${MAX_REFUSALS} refusals for ${code}.`);
      return this.next(open.cursor, `Scenario ${open.scenario.id} was ${closing}; its test is kept as unfinished.`);
    }
    // A test that ran to a verdict is kept as it ended: the refusals came after it.
    const quarantine = ended.verdict === "passed" ? undefined : quarantineOf("test", closing, ended);
    const reason = `${ended.verdict === "passed" ? "Its last run passed; the scenario was" : "The scenario was"} ${closing}.`;
    const classing: Classed = { class: quarantine === undefined ? "passed" : "failing-test", origin: { by: "harness", check: code }, reason };
    const outcome = this.keep(open, ended, quarantine, classing, code);
    this.journal.record(
      "error",
      `The scenario ${open.scenario.id} was ${closing}; the test of its last run that gave a verdict is kept, ${outcome}: ${open.path}.`,
    );
    return this.next(open.cursor, `Scenario ${open.scenario.id} was ${closing}, with the test of its last run: ${outcome}.`);
  }

  /** What a trial gave, for the agent, every declared value masked before the error is cut. */
  private described(trial: TestTrial): string {
    return described(trial, (text) => this.mask(text));
  }

  /** A text with every declared value masked. */
  private mask(text: string): string {
    return redactText(text, this.forms);
  }
}

/** The scenario open, with the file of its test. */
interface Open {
  readonly cursor: DesignCursor;
  readonly scenario: PlannedScenario;
  readonly path: string;
}

/** How a test is classed, before the date. */
type Classed = Omit<TestClassing, "at">;

/** The runs of the scenario open, as a design state lists them. */
function runsOf(cursor: DesignCursor): DesignedRun[] {
  return cursor.runs.map(({ verdict, errorClass: stopped, failedStep }) => ({
    ...(verdict === undefined ? {} : { verdict }),
    ...(stopped === undefined ? {} : { errorClass: stopped }),
    ...(failedStep === undefined ? {} : { failedStep }),
  }));
}

/** A run in a few words, for what was tried on a test left unfinished. */
function runText(run: DesignedRun): string {
  if (run.verdict === undefined) return "no verdict";
  if (run.verdict === "passed") return "passed";
  return `${run.verdict} on ${run.errorClass}${run.failedStep === undefined ? "" : ` at ${JSON.stringify(run.failedStep)}`}`;
}

/** Whether a run gave a verdict: it passed or failed. */
function judged(run: ScenarioRun): boolean {
  return run.verdict === "passed" || run.verdict === "failed";
}

/** Why a test is kept failing: the cause and the evidence, with where and on what its run failed. */
function quarantineOf(cause: FailureCause, evidence: string, run: ScenarioRun): Quarantine {
  return { cause, evidence, ...(run.failedStep === undefined ? {} : { failedStep: run.failedStep }), errorClass: run.errorClass! };
}

/** A text with its first letter in upper case. */
function capitalised(text: string): string {
  return `${text[0]!.toUpperCase()}${text.slice(1)}`;
}

/** A finding of the check, in one sentence the agent can act on: where, what, the rule or the code, and the example of the rule. */
function findingText(finding: TestFinding): string {
  const label = finding.kind === "charter" ? `rule ${finding.rule}` : `compiler ${finding.code}`;
  const example = finding.kind === "charter" && finding.example !== undefined ? ` Example: ${finding.example}` : "";
  return `Line ${finding.line}, column ${finding.column} (${label}): ${finding.message}${example}`;
}

/** The verdict of a file: `passed` when each of its tests passed, the first other verdict otherwise, and `not_run` without any test. */
export function verdictOf(trial: TestTrial): Verdict {
  return trial.tests.find((test) => test.verdict !== "passed")?.verdict ?? (trial.tests.length === 0 ? "not_run" : "passed");
}

/**
 * What a trial gave, for the agent: each test with its verdict and, for one that did not pass, its error,
 * cut past `MAX_TOLD_ERROR` characters, its step and its trace.
 */
function described(trial: TestTrial, mask: (text: string) => string): string {
  const tests = trial.tests.map((test) => {
    const lines = [`- ${mask(test.id)}: ${test.verdict}.`];
    if (test.verdict !== "passed") {
      const error = mask(test.reason);
      lines.push(`  Error: ${error.length > MAX_TOLD_ERROR ? `${error.slice(0, MAX_TOLD_ERROR)}…` : error}`);
      if (test.failedStep !== undefined) lines.push(`  Failed step: ${mask(test.failedStep)}`);
      if (test.trace !== undefined) lines.push(`  Trace: ${test.trace}`);
    }
    return lines.join("\n");
  });
  const logs = trial.tests.some((test) => test.verdict !== "passed") ? [`The logs of the services since ${trial.startedAt} tell what they did meanwhile.`] : [];
  return [`Run of the file: ${verdictOf(trial)}.`, ...tests, ...logs].join("\n");
}

/** A line of a snapshot of a field that takes a password: the page asks to sign in. */
const PASSWORD_FIELD = /^- textbox "[^"]*password[^"]*"/i;

/** What the agent is told of a run that failed on a page that asks to sign in. */
const SIGNED_OUT = `The page at the failure asks to sign in: the test starts signed out, and signs in nowhere. Sign in at its first step, with the lines the browser tools gave when you signed in, which read the account from process.env; a locator or a wait would not get past this page.`;

/** Whether a test that failed was left signed out: the page at the failure asks for a password, and the test types no credential of an account. */
function signedOut(page: readonly string[], content: string): boolean {
  return page.some((line) => PASSWORD_FIELD.test(line)) && !/\.fill\(process\.env\./.test(content);
}
