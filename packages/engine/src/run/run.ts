import { freeQueryRefusals, type KnowledgeAccess, type PageWatcher } from "@open-qa-stack/tools";
import { START_ADVICE } from "../configuration/start-advice.ts";
import { posix, relative, sep } from "node:path";
import {
  configurationRefusal,
  activityRefusal,
  CONFIG_FILE_NAME,
  lessonsFor,
  lessonsRule,
  runIdAt,
  declaredValues,
  storedDocumentSources,
  ExitCode,
  InvalidConfigurationError,
  isReadIn,
  NoConfigurationError,
  roleConfig,
  scopedConfig,
  type AgentRuntime,
  type ModelRole,
  type DomainSetting,
  validateConfig,
  type ConfigurationRevision,
  type CommandRunner,
  type DataRecordStorePort,
  type DocumentStorePort,
  type ExitCodeValue,
  type Lesson,
  type MemoryStorePort,
  type ResolvedConfig,
  type RunState,
  type Step,
  type TestVerdict,
  type LastVerdict,
  type TraceLine,
  rateLimited,
  testFolders,
  type SharedBrowserReader,
  type UncoveredRequest,
} from "@open-qa-stack/domain";
import {
  Cartographer,
  Designer,
  DesignPasses,
  DesignRounds,
  existingTests,
  KnownRoutes,
  MadeRecords,
  Receptionist,
  RecordLedger,
  setAsideTests,
  type DesignerOptions,
  type DesignOutcome,
  type Inbox,
  type JournalEntry,
  type ReceptionCatalog,
} from "@open-qa-stack/agents";
import { CharterCheck, reviewerCharter, writerCharter, LocalRunner, PinnedRun, resolveCharter, TrialRunner, type ActiveRule } from "@open-qa-stack/harness";
import type { SessionScope } from "@open-qa-stack/domain/sessions";
import type { ConfigurationSource } from "../ports/configuration-source.ts";
import type { JournalOutput } from "../ports/journal-output.ts";
import type { OpenRuntime } from "../ports/open-runtime.ts";
import type { RunReference } from "../ports/run-reference.ts";
import type { RunStore } from "../ports/run-store.ts";
import { CountedRuntime } from "../runtime/counted-runtime.ts";
import { GuardedRuntime } from "../runtime/guarded-runtime.ts";
import { LessonedRuntime } from "../runtime/lessoned-runtime.ts";
import { RunStoppedError } from "../runtime/run-stopped-error.ts";
import { SpokenRuntime } from "../runtime/spoken-runtime.ts";
import { StoppableRuntime } from "../runtime/stoppable-runtime.ts";
import { TeamRuntime } from "../runtime/team-runtime.ts";
import { exitCodeOf } from "./exit-code.ts";
import { missingPrerequisites } from "./prerequisites.ts";
import { RunJournal } from "./run-journal.ts";
import type { StepSkips } from "./step-skips.ts";
import { coupledBrief, coupledKinds, coupledTests, earlierFailures, failedTests, passedLast, passedTests, type CoupledTest } from "./coupled-tests.ts";
import { runnableTests } from "./runnable-tests.ts";
import { writeStoredDocuments } from "./stored-documents.ts";

/** The rule of the charter that ends each step of a test with a screenshot, which the skeleton of a test then holds. */
const SCREENSHOT_RULE = "PW-SHOT-01";

/** What a run needs: what to run, and the ports its host plugs it into. */
export interface RunOptions {
  /** Absolute path of the test repository, the folder the run works in. */
  readonly repositoryRoot: string;
  /** The environment to run against; the only one declared by default. */
  readonly environment?: string;
  /** What to test, in the developer's words; the designer works on the whole knowledge base without it. */
  readonly brief?: string;
  /** `map` for a run that maps the knowledge alone: it ends once the knowledge base is written, and designs no test. */
  readonly purpose?: "map";
  /**
   * Where the receptionist reads the tests the instance keeps: given, the brief goes to the receptionist first, which
   * answers it — the run then ends, having mapped and designed nothing — or has tests designed at the levels it
   * chooses among those of the configuration. A run without it, or without a brief, maps or designs at once.
   */
  readonly reception?: ReceptionCatalog;
  /**
   * The branch of an earlier run whose tests this one goes on with: the design checks it out and commits on it, and
   * the state names it whatever the design wrote; a new branch by default.
   */
  readonly branch?: string;
  /** Where the configuration is read: the revision in force, once it is in step with the configuration file. */
  readonly configuration: ConfigurationSource;
  /**
   * What of the project the run keeps its work to: the configuration is kept to its applications and levels, and the
   * design to its domains; the whole project when left out.
   */
  readonly scope?: SessionScope;
  /**
   * How long the agents wait for the person to answer a question, in milliseconds, before the arbiter answers in their
   * place, for a session whose person asked to be questioned; the arbiter answers at once when left out.
   */
  readonly questionWaitMs?: number;
  /** Where the documents of the knowledge sources the instance keeps are read, which the cartography writes to the state folder first. */
  readonly documents: Pick<DocumentStorePort, "documents">;
  /** Where the memories of the agents are kept, which they recall and add to. */
  readonly memory: MemoryStorePort;
  /** Reads the browser of the instance the session was asked from, as it is now; none for a session asked otherwise. */
  readonly sharedBrowser?: SharedBrowserReader;
  /** The lessons the people of the project gave the agents, which each is given for its work; none by default. */
  readonly lessons?: readonly Lesson[];
  /**
   * Where the records the agents call an API on are kept from a run to the next, with the tests that rely on them;
   * each run knows those it saw alone when left out.
   */
  readonly dataRecords?: DataRecordStorePort;
  /** What a person set of the domains of the knowledge, which the design follows; nothing by default. */
  readonly domainSettings?: readonly DomainSetting[];
  /** The environment of the process: the secrets and the accounts the configuration names. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Receives the journal, an entry at a time, and keeps it. */
  readonly journal: JournalOutput;
  /** Receives each line of the trace of the agents as it is written, to follow the run; nothing follows it otherwise. */
  readonly follow?: (line: TraceLine) => void;
  /** Watches the pages the agents drive, as a person who follows the run sees them; nothing watches them otherwise. */
  readonly watch?: PageWatcher;
  /** Opens the inbox of the run, which a person speaks to its agents through: the messages they send while it is going, wherever the host takes them from. */
  readonly openInbox: (run: RunReference) => Inbox;
  /** Keeps the state of the run. */
  readonly store: RunStore;
  /** What came of each test the last time the instance ran it, which tells whether a test the run did not run before passed then; none by default. */
  readonly lastVerdicts?: () => Promise<readonly LastVerdict[]>;
  /** Opens the runtime of the agents on the model of the configuration. */
  readonly openRuntime: (config: ResolvedConfig) => Promise<OpenRuntime>;
  /** Runs the commands of the machine and of the tests; a `LocalRunner` in the test repository by default. */
  readonly runner?: CommandRunner;
  /** Makes the SQL client the role of each database is read with, before any agent is given its tools; PostgreSQL by default. */
  readonly sqlClient?: KnowledgeAccess["sqlClient"];
  /** The clock; the system clock by default. */
  readonly now?: () => Date;
  /** The steps a person skips while the run goes on; none by default. */
  readonly skips?: StepSkips;
  /** Aborted by the host to ask the run to stop: its agents refuse to go on, no other step starts, and the run goes to its summary. */
  readonly stop?: AbortSignal;
}

/**
 * A run of the engine: it reads the configuration in force, checks the machine, maps the target, designs tests on a
 * new local branch, or on the branch of an earlier run it goes on with, runs them, and writes a summary. A run given
 * where the tests of the instance are read hands its brief to the receptionist first, which may answer it alone.
 *
 * @remarks
 * The run works in the test repository, a folder, whoever hosts it: the branch, the tests, the cards and the
 * traces are written there. What differs from a host to another goes through the ports of its options: the
 * configuration, the documents the instance keeps, the memory of the agents, the journal, the inbox, the store of the state, the runtime of
 * the agents, the commands and the clock. The cartography starts by writing those documents to the state folder,
 * where the agents read them.
 *
 * Each step starts only when the one before succeeded; once the prerequisites passed, the summary closes the
 * runtime of the agents and writes the state whatever the end of the others. A missing or invalid configuration stops the run
 * before anything else, with nothing written to the test repository. Nothing is pushed, and the git
 * configuration of the repository is left as it is. The journal goes to its output, which keeps it once the
 * prerequisites passed; every declared secret is masked. The guardrail of the
 * autonomy, counted from the start of the run, stops every task of the agents.
 *
 * The prerequisites read, once, the role each database of the environment is connected with. One whose role can
 * reach its server is read without free queries: the journal says so there, naming the database, its applications
 * and the role to declare instead, and no agent of the run is given the tool that runs them.
 *
 * While the run is going, a person speaks to its agents through its inbox: the session that leads the step
 * under way receives a message, and those that lead a step later in the run are recalled it. A message no
 * session could receive is told in the journal of the summary.
 *
 * A host stops a run by aborting the signal it gave it. Nothing is killed: the runtime of the agents refuses
 * to go on, the step under way stops on that refusal, no other step starts, and the summary closes the run,
 * which ends as one a step stopped.
 *
 * A run a limit stopped in its cartography or its design keeps what it produced, and says so: the cards made,
 * the plan accepted and the tests kept stay in the test repository. It is not resumed: the next run maps only
 * the sources without an up-to-date card, and designs anew.
 */
export class Run {
  private readonly options: RunOptions;

  /** @param options - What the run needs. */
  public constructor(options: RunOptions) {
    this.options = options;
  }

  /**
   * Runs the steps, in order.
   *
   * @returns The exit code; `5` when a step stopped on an unexpected error, which the journal tells.
   * @throws Error when the journal or the state of the run cannot be written, or an output refuses a line.
   */
  public async run(): Promise<ExitCodeValue> {
    const now = this.options.now ?? (() => new Date());
    const started = now();
    const early = new RunJournal(this.options.journal, now, []);
    const loaded = await this.configuration(early, now);
    if (typeof loaded === "number") return loaded;
    const { config, environment, rules, stored } = loaded;
    const { brief } = this.options;
    const journal = new RunJournal(this.options.journal, now, declaredValues(config, this.options.env));
    journal.adopt(early.entries);
    const runId = runIdAt(started);
    const reference: RunReference = { runId, stateDir: config.repository.stateDir };
    // What a person sends to the inbox while the run is going reaches the agent at work, and holds for those after it.
    const inbox = this.options.openInbox(reference);
    const steps: { step: Step; durationMs: number; modelRequests: number }[] = [{ step: "configuration", durationMs: loaded.durationMs, modelRequests: 0 }];
    // The requests of a step are those its sessions sent to the model, whatever its end.
    const opened = new Map<string, { readonly counted: CountedRuntime; readonly open: OpenRuntime }>();
    const requests = (): number => [...opened.values()].reduce((total, { counted }) => total + counted.modelRequests, 0);
    const timed = async <T>(step: Step, body: () => Promise<{ value: T; ok: boolean }>): Promise<{ value: T; ok: boolean }> => {
      const at = now().getTime();
      const before = requests();
      const close = (ok: boolean): void => {
        const durationMs = now().getTime() - at;
        const modelRequests = requests() - before;
        steps.push({ step, durationMs, modelRequests });
        journal.record(step, "finished", ok ? succeeded(step) : `The ${step} did not succeed.`, { durationMs, modelRequests });
      };
      try {
        journal.record(step, "started", `The ${step} starts.`);
        const done = await body();
        close(done.ok);
        return done;
      } catch (error) {
        journal.record(
          step,
          "error",
          error instanceof RunStoppedError
            ? `The ${step} stopped: the run was asked to stop.`
            : `The ${step} stopped on an unexpected error: ${messageOf(error)}`,
        );
        close(false);
        throw error;
      }
    };
    // A run asked to stop starts no other step of its chain: the one that would have started tells so.
    const unlessStopped: typeof timed = (name, body) => {
      if (this.options.stop?.aborted !== true) return timed(name, body);
      journal.record(name, "info", `The run was asked to stop: the ${name} does not start.`);
      throw new RunStoppedError();
    };
    const runner = this.options.runner ?? new LocalRunner(this.options.repositoryRoot);
    const prerequisites = await timed("prerequisites", async () => {
      const [missing, refusals] = await Promise.all([
        missingPrerequisites(config, this.options.repositoryRoot, runner, this.options.env),
        freeQueryRefusals(
          config.knowledge.filter((source) => isReadIn(source, environment)),
          { env: this.options.env, ...(this.options.sqlClient === undefined ? {} : { sqlClient: this.options.sqlClient }) },
        ),
      ]);
      for (const problem of missing) journal.record("prerequisites", "error", problem);
      // A tool every call of which would be refused is given to no agent: the run says so once, here.
      for (const { note } of refusals) journal.record("prerequisites", "info", note);
      return { value: refusals.map(({ source }) => source), ok: missing.length === 0 };
    });
    if (!prerequisites.ok) return ExitCode.prerequisite;
    const withoutFreeQuery = prerequisites.value;
    journal.keep(reference);
    const state = {
      formatVersion: 1 as const,
      runId,
      environment,
      ...(brief === undefined ? {} : { brief }),
      startedAt: started.toISOString(),
      designed: [] as string[],
      tests: [] as TestVerdict[],
      journal: this.options.journal.location(reference),
    };
    let found: Partial<RunState> = {};
    const finish = async (exitCode: ExitCodeValue): Promise<ExitCodeValue> => {
      const written: RunState = { ...state, ...found, exitCode, steps, durationMs: now().getTime() - started.getTime() };
      await timed("summary", async () => {
        if (written.stoppedBy !== undefined) journal.record("summary", "info", stoppedByLimit(written));
        // What the brief asks and no test covers is said once more where the run ends, each once, as the verdict counts it.
        for (const { asked, reason } of distinctUncovered(written.uncovered ?? []))
          journal.record("summary", "error", `No test covers what the brief asks: ${asked} ${reason}`);
        // A message that came once no session would open any more was read by no one: the person is told which.
        for (const { number } of inbox.pending())
          journal.record("summary", "info", `The message ${number} of the person was not delivered: no agent was at work to receive it.`);
        // A runtime that cannot be closed is told, and the state is written all the same.
        for (const { open } of opened.values())
          await open
            .close()
            .catch((error: unknown) => journal.record("summary", "error", `The runtime of the agents could not be closed: ${messageOf(error)}`));
        await this.options.store.write(reference, written);
        return { value: undefined, ok: true };
      });
      return exitCode;
    };
    // What the team asks of an agent is told once a run, in the step its role works in.
    const followed = new Set<string>();
    // The agents of a role are given the lessons the people of the project gave for its work: the cartographer those of the
    // discovery, the others those of the design, each with the application it is kept to.
    const lessoned = (runtime: AgentRuntime, role: ModelRole): AgentRuntime => {
      const rule = lessonsRule(lessonsFor(this.options.lessons ?? [], role === "cartographer" ? "discovery" : "design"));
      return rule === "" ? runtime : new LessonedRuntime(runtime, rule);
    };
    const asked = (runtime: AgentRuntime, role: ModelRole): AgentRuntime =>
      lessoned(
        new TeamRuntime(runtime, config.agents, (agent, part, digest) => {
          const what = part === "prompt" ? "a prompt of the team" : "the instructions of the team";
          if (!followed.has(`${agent} ${part}`))
            journal.record(role === "cartographer" ? "cartography" : "design", "info", `The ${agent} follows ${what} (${digest}).`);
          followed.add(`${agent} ${part}`);
        }),
        role,
      );
    // The runtime of a role is opened by the first step that calls its model; roles on the same model share it.
    const agents = async (role: ModelRole): Promise<AgentRuntime> => {
      const own = roleConfig(config, role);
      const key = JSON.stringify(own.model);
      const known = opened.get(key);
      if (known !== undefined) return asked(known.counted, role);
      const open = await this.options.openRuntime(own);
      const { guardrailMinutes } = config.autonomy.limits;
      // Every session of the run speaks to the person in their language.
      const spoken = new SpokenRuntime(open.runtime, config.language);
      const stoppable = this.options.stop === undefined ? spoken : new StoppableRuntime(spoken, this.options.stop);
      const counted = new CountedRuntime(new GuardedRuntime(stoppable, started.getTime() + guardrailMinutes * 60_000, () => now().getTime()));
      opened.set(key, { counted, open });
      return asked(counted, role);
    };
    const observed = {
      inbox,
      ...(this.options.follow === undefined ? {} : { observe: this.options.follow }),
      ...(this.options.watch === undefined ? {} : { browser: { watch: this.options.watch } }),
    };
    /** Tells the model a role works with, when the configuration gives some role one of its own. */
    const told = (step: Step, role: ModelRole): void => {
      if (config.model.roles?.[role] !== undefined) journal.record(step, "info", `The ${role} works with the model ${config.model.roles[role].model}.`);
    };
    const chain = async (): Promise<ExitCodeValue> => {
      const { reception } = this.options;
      let levels = config.design.levels;
      // A run that maps the knowledge alone is asked nothing: it has no brief.
      if (reception !== undefined && brief !== undefined) {
        const received = await unlessStopped("reception", async () => {
          told("reception", "designer");
          const outcome = await new Receptionist({
            config: roleConfig(config, "designer"),
            environment,
            repositoryRoot: this.options.repositoryRoot,
            env: this.options.env,
            runtime: await agents("designer"),
            brief,
            levels,
            catalog: reception,
            inbox,
            ...(this.options.follow === undefined ? {} : { observe: this.options.follow }),
            now,
          }).run();
          if (outcome.kind === "failed") journal.record("reception", "error", outcome.reason);
          return { value: outcome, ok: outcome.kind !== "failed" };
        });
        const outcome = received.value;
        // A turn that designs nothing keeps the branch of the turns before, which the next one goes on with.
        found = this.options.branch === undefined ? {} : { branch: this.options.branch };
        if (outcome.kind === "failed") return ExitCode.interrupted;
        if (outcome.kind === "answered") {
          found = { ...found, answered: true };
          return ExitCode.passed;
        }
        levels = [...outcome.levels];
      }
      const mapped = await unlessStopped("cartography", async () => {
        // The agents read the documents the instance keeps where they read those of the repository: in a folder.
        await writeStoredDocuments(this.options.repositoryRoot, config.repository.stateDir, stored, this.options.documents);
        told("cartography", "cartographer");
        const outcome = await new Cartographer({
          config: roleConfig(config, "cartographer"),
          environment,
          repositoryRoot: this.options.repositoryRoot,
          env: this.options.env,
          runtime: await agents("cartographer"),
          memory: this.options.memory,
          concurrency: config.cartography.concurrency,
          withoutFreeQuery,
          ...observed,
        }).run();
        this.relay(journal, "cartography", outcome.journal);
        return { value: outcome, ok: outcome.knowledgeBase !== undefined };
      });
      if (!mapped.ok) {
        const limit = mapped.value.stoppedBy;
        if (limit !== undefined) found = { stoppedBy: { step: "cartography", limit } };
        return ExitCode.interrupted;
      }
      found = { knowledgeBase: this.inRepository(mapped.value.knowledgeBasePath!) };
      if (this.options.purpose === "map") return ExitCode.passed;
      const trials = new TrialRunner({ config, environment, repositoryRoot: this.options.repositoryRoot, runner, env: this.options.env });
      // A run stopped during a trial may have ended before the trial put its test back: the run starts from the repository as it was.
      const recovered = await trials.recover();
      // The tests the repository has are run before the design, when the configuration asks for it: those that pass then must pass after it.
      const reference = await this.reference(config, environment, runner, trials, unlessStopped, journal);
      if (reference?.report !== undefined) found = { ...found, referenceReport: reference.report };
      // Repairs the tests the suite found coupled to the data, as the design would, once it gave its tests.
      let repair: ((options: Partial<DesignerOptions>) => Promise<DesignOutcome>) | undefined;
      const designed = await unlessStopped("design", async () => {
        if (recovered !== undefined)
          journal.record(
            "design",
            "info",
            `${recovered} was under trial when a run was stopped: it was put back as the repository had it, and its scenario is written again.`,
          );
        // The tests are checked against the dependencies of the test repository: they are installed first.
        const prepared = await trials.prepare();
        if (!prepared.ok) {
          journal.record("design", "error", prepared.reason);
          return { value: { ok: false, tests: [], journal: [] } as Partial<Awaited<ReturnType<DesignRounds["run"]>>> & DesignOutcome, ok: false };
        }
        // The levels asked are designed one after the other, each building on those below, unless the configuration asks for one plan.
        told("design", "designer");
        told("design", "reviewer");
        const ledger = new RecordLedger(await (this.options.dataRecords?.records() ?? Promise.resolve([])), now);
        const designing = {
          config: roleConfig(config, "designer"),
          repositoryRoot: this.options.repositoryRoot,
          env: this.options.env,
          runtime: await agents("designer"),
          reviewRuntime: await agents("reviewer"),
          memory: this.options.memory,
          writerCharter: writerCharter(rules, config.repository),
          check: new CharterCheck({ repository: this.options.repositoryRoot, rules }),
          screenshots: rules.some((rule) => rule.id === SCREENSHOT_RULE),
          runner: trials,
          reviewPlan: config.design.reviewPlan,
          reviewTests: config.design.reviewTests,
          reviewCode: config.design.reviewCode,
          reviewerCharter: reviewerCharter(rules, config.repository),
          levels,
          // The scenarios each plan accepts are done again by the later passes and rounds, and by a repair, in one call.
          routes: new KnownRoutes(),
          // What the agents create while they explore is known to every later session: no test relies on it.
          made: new MadeRecords(),
          // What the agents read, create, change or remove is known from a run to the next, with the tests that rely on it.
          ledger,
          withoutFreeQuery,
          ...(this.options.scope?.domains === undefined ? {} : { domains: this.options.scope.domains }),
          ...(this.options.domainSettings === undefined ? {} : { domainSettings: this.options.domainSettings }),
          ...observed,
          ...(this.options.questionWaitMs === undefined ? {} : { questionWaitMs: this.options.questionWaitMs }),
          ...(this.options.sharedBrowser === undefined ? {} : { sharedBrowser: this.options.sharedBrowser }),
          ...(brief === undefined ? {} : { brief }),
          ...(this.options.branch === undefined ? {} : { continuedBranch: this.options.branch }),
        };
        const design = (options: DesignerOptions) => new Designer(options).run();
        repair = (changes) => design({ ...designing, ...changes });
        const { batch, guardrailMinutes } = config.autonomy.limits;
        // The design is made by rounds, each one the passes of the levels asked, until the batch wrote what it may or brings nothing new.
        // A pass that wrote no test in a round is not made again in the next ones.
        const barren = new Set<string>();
        const outcome = await new DesignRounds(
          designing,
          { ...batch, deadline: started.getTime() + guardrailMinutes * 60_000, now: () => now().getTime() },
          (round) => new DesignPasses(round, config.design.passes, false, design, config.design.apiTests, barren).run(),
          config.design.visualTests ? (visual) => design({ ...visual, levels: ["functional"] }) : undefined,
        ).run();
        await this.options.dataRecords?.keep(ledger.changes());
        this.relay(journal, "design", outcome.journal);
        return { value: outcome, ok: outcome.ok };
      });
      const tests = designed.value.tests.map((test) => test.path);
      const { statePath, stoppedBy, uncovered = [], batch } = designed.value;
      // The tests of a run that goes on with an earlier one are on its branch, whether this one added any or not.
      const branch = designed.value.branch ?? this.options.branch;
      found = {
        ...found,
        ...(uncovered.length === 0 ? {} : { uncovered }),
        ...(branch === undefined ? {} : { branch }),
        designed: tests,
        ...(batch === undefined ? {} : { batch }),
        ...(statePath === undefined ? {} : { designState: this.inRepository(statePath) }),
      };
      // A design a limit cut short says so, even once it gave its tests.
      if (stoppedBy !== undefined) found = { ...found, stoppedBy: { step: "design", limit: stoppedBy } };
      const { run, leftOut } = runnableTests(designed.value.tests);
      // A design that left a scenario without a test still gave the others: they are run, and the run does not end as passed.
      // One that gave no test to run has nothing to go on with. One a limit cut short has its tests run once, so that the run
      // says what they are worth together; no agent is left to repair them, and the run ends as interrupted.
      const partial = !designed.ok;
      const cut = stoppedBy !== undefined;
      if ((partial || cut) && run.length === 0) return ExitCode.interrupted;
      if (cut)
        journal.record(
          "design",
          "info",
          "The design was cut short by a limit: the tests it gave are run once, none is repaired, and the run ends as interrupted.",
        );
      else if (partial) journal.record("design", "info", "The design is incomplete: the tests it gave are run, and the run cannot end as passed.");
      // The tests the repository already had are run again after the new ones, which may have broken what they verify; those a
      // design set aside are not. A design that gave no new test, the brief being covered, has them run all the same.
      const earlier = await this.earlierTests(config.repository, tests);
      // A design whose plan holds no scenario, in a repository without a test, gave nothing to run: nothing is verified.
      if (run.length === 0 && earlier.length === 0) {
        journal.record("design", "info", "No test is run: the design gave none.");
        return exitCodeOf([]);
      }
      const executed = await unlessStopped("execution", async () => {
        if (tests.length > 0)
          journal.record(
            "execution",
            "info",
            `${run.length} of the ${tests.length} tests designed are run; left out as unfinished, duplicate or unfeasible: ${leftOut.join(", ") || "none"}.`,
          );
        if (earlier.length > 0)
          journal.record(
            "execution",
            "info",
            `${earlier.length === 1 ? "1 test the repository already had is" : `${earlier.length} tests the repository already had are`} run again${run.length === 0 ? "" : " after them"}.`,
          );
        // The dependencies the design installed serve the execution as well.
        const suite = (tests: readonly string[] = [...run, ...earlier]) =>
          new PinnedRun({
            config,
            environment,
            repositoryRoot: this.options.repositoryRoot,
            tests,
            runner,
            env: this.options.env,
            preparation: trials.prepare(),
          }).run();
        let outcome = await suite();
        // The suite without the tests of the run tells which tests the repository had they broke: run once, when needed.
        let without: readonly TestVerdict[] | undefined;
        const before = async () => (without ??= (await suite(earlier)).result.tests);
        // Whether a test the repository had passed before the run: as the step of reference found, or else as the instance last ran it.
        const last = reference === undefined ? ((await this.options.lastVerdicts?.().catch(() => [])) ?? []) : [];
        const passedBefore = (path: string) => (reference === undefined ? passedLast(last, path, environment) : reference.passed.has(path));
        // A test that passed alone and fails in the suite depends on data the others change, and a test the repository had that
        // passed without the tests of the run and fails after them was broken by them: the agent repairs them, and the suite runs
        // again, as long as each round leaves fewer to repair.
        let left = Number.POSITIVE_INFINITY;
        // A design a limit cut short leaves no agent to repair a test.
        const mend = cut ? undefined : repair;
        while (this.options.stop?.aborted !== true) {
          const coupled = coupledTests(designed.value.tests, outcome.result.tests);
          const failedEarlier = failedTests(earlier, outcome.result.tests);
          if (coupled.length + failedEarlier.length === 0 || mend === undefined) break;
          // A suite an API refused calls to, for their rate, fails tests whatever their data: no repair would make them pass.
          if (outcome.result.tests.some((test) => test.verdict === "failed" && rateLimited(test.reason))) {
            journal.record(
              "execution",
              "info",
              `These tests failed in the suite, which an API answered 429, too many requests: their failures may come from the limit of rate of its calls rather than from data other tests change, and they are not repaired. Raise the limit in the environment of the tests, or run fewer tests at once: ${[...coupled, ...failedEarlier].map(({ path }) => path).join(", ")}.`,
            );
            break;
          }
          const { broken, byData, before: red } = await earlierFailures(failedEarlier, passedBefore, before);
          if (left === Number.POSITIVE_INFINITY) this.tellUnrepaired(journal, earlier.length, red, byData);
          const repairs = [...coupled, ...broken];
          if (repairs.length === 0) break;
          if (repairs.length >= left) {
            journal.record(
              "execution",
              "info",
              `The last repair left as many tests failing in the suite: the repairs stop, and these tests stay as they are: ${repairs.map(({ path }) => path).join(", ")}.`,
            );
            break;
          }
          left = repairs.length;
          if (coupled.length > 0)
            journal.record(
              "execution",
              "info",
              `${coupled.length} of the ${run.length} tests designed passed alone and failed in the suite, depending on data other tests change: they are repaired, then the suite runs again: ${coupled.map(({ path }) => path).join(", ")}.`,
            );
          if (broken.length > 0)
            journal.record(
              "execution",
              "info",
              `${broken.length} of the ${earlier.length} tests the repository already had passed without the tests of this run and failed after them, which broke them: they are repaired, then the suite runs again: ${broken.map(({ path }) => path).join(", ")}.`,
            );
          // A design reads the tests of its kind alone: those of the APIs are repaired by a design of the APIs, the others by one of the screens.
          for (const { api, tests: kind } of coupledKinds(repairs, config.repository)) {
            const repaired = await mend({
              brief: coupledBrief(kind),
              suiteFailures: new Map(kind.map(({ path, reason }) => [path, reason])),
              // A design that gave a test that passed committed it on its branch: the repair goes on with it.
              continuedBranch: branch!,
              api,
            });
            this.relay(journal, "execution", repaired.journal);
          }
          outcome = await suite();
          const still = failedTests(
            repairs.map(({ path }) => path),
            outcome.result.tests,
          ).length;
          journal.record("execution", "info", `${repairs.length - still} of the ${repairs.length} tests repaired pass in the suite now.`);
        }
        for (const test of outcome.result.tests)
          journal.record(
            "execution",
            test.verdict === "passed" ? "info" : "error",
            `${test.verdict}: ${test.id}. ${test.verdict === "passed" ? "" : test.reason}`.trim(),
          );
        return { value: outcome, ok: true };
      });
      const { result, resultPath } = executed.value;
      found = {
        ...found,
        run: this.inRepository(resultPath),
        ...(result.report === undefined ? {} : { report: result.report }),
        tests: result.tests.map((test) => ({ ...test, reason: journal.mask(test.reason) })),
      };
      if (cut) return ExitCode.interrupted;
      const code = exitCodeOf(result.tests.map((test) => test.verdict));
      // A run whose plan leaves out what the brief asks did not test all it was asked: it does not end as passed.
      return (partial || uncovered.length > 0) && code === ExitCode.passed ? ExitCode.unsettled : code;
    };
    let exitCode: ExitCodeValue;
    try {
      exitCode = await chain();
    } catch {
      // The step that stopped told why in the journal; the state keeps what the steps before produced.
      exitCode = ExitCode.interrupted;
    }
    return await finish(exitCode);
  }

  /**
   * The tests the repository had before the design: every test file of its applications but those the design wrote, and
   * those a design set aside — unfinished, duplicate or unfeasible.
   *
   * @param repository - Where the configuration puts the tests and the state.
   * @param designed - The paths of the tests the design wrote.
   * @returns Their paths, in the order of the repository.
   */
  private async earlierTests(repository: ResolvedConfig["repository"], designed: readonly string[]): Promise<string[]> {
    const { repositoryRoot } = this.options;
    const aside = await setAsideTests(repositoryRoot, repository.stateDir);
    return (await existingTests(repositoryRoot, testFolders(repository)))
      .map(({ path }) => path)
      .filter((path) => !designed.includes(path) && !aside.has(path));
  }

  /**
   * Runs the tests the repository has before the design, in a step of its own, when the configuration asks for it.
   *
   * @returns The tests that passed then, by their path, and the report of the runner; `undefined` when the step did not run, the
   * configuration sparing it or the repository having no test.
   */
  private async reference(
    config: ResolvedConfig,
    environment: string,
    runner: CommandRunner,
    trials: TrialRunner,
    step: <T>(name: Step, body: () => Promise<{ value: T; ok: boolean }>) => Promise<{ value: T; ok: boolean }>,
    journal: RunJournal,
  ): Promise<{ readonly passed: ReadonlySet<string>; readonly report: string | undefined } | undefined> {
    if (!config.design.reference) return undefined;
    const tests = await this.earlierTests(config.repository, []);
    if (tests.length === 0) return undefined;
    // A person may skip the step: before it starts, it is left out; while it runs, its tests are stopped.
    const skip = this.options.skips?.signal("reference");
    const asked = () => skip?.aborted === true;
    const skipped = () => {
      journal.record(
        "reference",
        "info",
        "The person skipped the run of the tests the repository has: the run goes on without that reference, and the last verdict the instance keeps of each test tells whether it passed before.",
      );
      return { value: undefined, ok: true };
    };
    const ran = await step("reference", async () => {
      if (asked()) return skipped();
      journal.record(
        "reference",
        "info",
        `The tests the repository has are run before the design, ${tests.length} of them: those that pass must pass after it.`,
      );
      const { result } = await new PinnedRun({
        config,
        environment,
        repositoryRoot: this.options.repositoryRoot,
        tests,
        runner,
        env: this.options.env,
        preparation: trials.prepare(),
        ...(skip === undefined ? {} : { signal: skip }),
      }).run();
      if (asked()) return skipped();
      const passed = passedTests(tests, result.tests);
      journal.record("reference", "info", `${passed.size} of the ${tests.length} tests the repository has pass before the design.`);
      return { value: { passed, report: result.report }, ok: true };
    });
    return ran.value;
  }

  /** Tells the tests the repository had that failed in the suite and are not repaired, by what broke them. */
  private tellUnrepaired(journal: RunJournal, count: number, before: readonly CoupledTest[], byData: readonly CoupledTest[]): void {
    const paths = (tests: readonly CoupledTest[]) => tests.map(({ path }) => path).join(", ");
    if (before.length > 0)
      journal.record(
        "execution",
        "info",
        `${before.length} of the ${count} tests the repository already had did not pass before this run: it did not break them, and does not repair them: ${paths(before)}.`,
      );
    if (byData.length > 0)
      journal.record(
        "execution",
        "info",
        `${byData.length} of the ${count} tests the repository already had passed before this run and fail even without its tests: the data its design changed broke them, which no repair of a test puts back. Put their data back, or give the environment a command that resets them: ${paths(byData)}.`,
      );
  }

  /** A path of the test repository, relative to it and with forward slashes, as the state keeps it. */
  private inRepository(path: string): string {
    return relative(this.options.repositoryRoot, path).split(sep).join(posix.sep);
  }

  /** The configuration, the environment and the rules of the charter, or the exit code when they cannot be had. */
  private async configuration(
    journal: RunJournal,
    now: () => Date,
  ): Promise<{ config: ResolvedConfig; environment: string; rules: ActiveRule[]; stored: string[]; durationMs: number } | ExitCodeValue> {
    const at = now().getTime();
    journal.record("configuration", "started", "The configuration starts.");
    const revision = await this.options.configuration.current().catch((error: unknown) => refused(journal, error));
    if (revision === undefined) return ExitCode.configuration;
    const result = validateConfig(JSON.stringify(revision.document), this.options.env);
    if (!result.ok) {
      // The revision is valid by the schema: what is left is the environment, each error at the key that names a variable.
      for (const error of result.errors) journal.record("configuration", "error", configurationRefusal(revision.document, error));
      return ExitCode.configuration;
    }
    const declared = [...new Set(result.config.applications.flatMap((application) => application.environments.map((environment) => environment.name)))];
    const environment = this.options.environment ?? (declared.length === 1 ? declared[0] : undefined);
    if (environment === undefined) {
      journal.record("configuration", "error", `Several environments are declared (${declared.join(", ")}); name one with --environment.`);
      return ExitCode.configuration;
    }
    if (!declared.includes(environment)) {
      journal.record("configuration", "error", `The environment ${environment} is not declared; the configuration declares ${declared.join(", ")}.`);
      return ExitCode.configuration;
    }
    const scoped = scopedConfig(result.config, this.options.scope);
    if (!scoped.ok) {
      for (const error of scoped.errors) journal.record("configuration", "error", error);
      return ExitCode.configuration;
    }
    const config = scoped.config;
    // A session that writes tests is refused where an application in its scope forbids it; a mapping writes none.
    const refusal = this.options.purpose === "map" ? undefined : activityRefusal(config.applications, environment, "design");
    if (refusal !== undefined) {
      journal.record("configuration", "error", refusal);
      return ExitCode.configuration;
    }
    const charter = resolveCharter(config.charter);
    if (!charter.ok) {
      for (const error of charter.errors) journal.record("configuration", "error", `${error.path}: ${error.message}`);
      return ExitCode.configuration;
    }
    const durationMs = now().getTime() - at;
    journal.record("configuration", "finished", `The configuration is valid; the run targets the environment ${environment}.`, {
      durationMs,
      modelRequests: 0,
      scope: {
        environment,
        applications: config.applications.map((application) => application.id),
        levels: config.design.levels,
        ...(this.options.scope?.domains === undefined ? {} : { domains: this.options.scope.domains }),
        guardrailMinutes: config.autonomy.limits.guardrailMinutes,
      },
    });
    return { config, environment, rules: charter.rules, stored: storedDocumentSources(revision.document), durationMs };
  }

  /** Writes the entries of the journal of a role to the journal of the run. */
  private relay(journal: RunJournal, step: Step, entries: readonly JournalEntry[]): void {
    for (const entry of entries) journal.record(step, entry.level, entry.source === undefined ? entry.message : `${entry.source}: ${entry.message}`);
  }
}

/**
 * What the journal says of a step that succeeded. The summary is written whatever the run came to: it says so,
 * rather than read as a run that succeeded.
 */
function succeeded(step: Step): string {
  return step === "summary" ? "The summary of the run was written." : `The ${step} succeeded.`;
}

/**
 * Tells in the journal why the configuration cannot be had, and what to do.
 *
 * @returns Nothing, once it is told.
 * @throws The error, when it is not one the configuration refuses with: the store cannot be read.
 */
function refused(journal: RunJournal, error: unknown): ConfigurationRevision | undefined {
  if (error instanceof NoConfigurationError) {
    journal.record("configuration", "error", `${error.message} ${START_ADVICE}`);
    return undefined;
  }
  if (!(error instanceof InvalidConfigurationError)) throw error;
  for (const found of error.errors) journal.record("configuration", "error", `${found.path || "/"}: ${found.message}`);
  // A run reads the file only on an instance that keeps no revision: there is none in force to write over it.
  journal.record("configuration", "error", `${CONFIG_FILE_NAME} is not a valid configuration: correct it.`);
  return undefined;
}

/**
 * What the brief asks and the plans leave out, each once: the passes of a design may each say the same.
 *
 * @param uncovered - What the plans of the design leave out, in their order.
 * @returns Each request once, the first reason given for it kept.
 */
function distinctUncovered(uncovered: readonly UncoveredRequest[]): UncoveredRequest[] {
  return uncovered.filter((request, at) => uncovered.findIndex((other) => other.asked === request.asked) === at);
}

/** What the summary of a run a limit stopped says of it. */
function stoppedByLimit(state: RunState): string {
  const { step, limit } = state.stoppedBy!;
  return `The ${step} was stopped by its ${limit} limit: what it produced is kept in the test repository.`;
}

/** The message of an error, or the value thrown. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
