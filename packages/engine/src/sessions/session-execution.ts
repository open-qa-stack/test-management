import type { PageWatcher } from "@open-qa-stack/tools";
import { journalLine, RunThread, traceLine, type RunLine } from "@open-qa-stack/domain";
import type { Session, SessionResult } from "@open-qa-stack/domain/sessions";
import { KnowledgeDomains } from "../knowledge/knowledge-domains.ts";
import { Run } from "../run/run.ts";
import { DesignedTests } from "../reviews/designed-tests.ts";
import { RepositoryTests } from "../tests/repository-tests.ts";
import { liveRuntime } from "../runtime/live-runtime.ts";
import { environmentOf } from "../secrets/environment-of.ts";
import { ExecutionRecorder } from "./execution-recorder.ts";
import { SessionJournal } from "./session-journal.ts";
import { SessionRunStore } from "./session-run-store.ts";
import type { StepSkips } from "../run/step-skips.ts";
import { sessionTurn } from "./session-turn.ts";
import { receptionCatalog } from "./reception-catalog.ts";
import { SessionWriter } from "./session-writer.ts";
import type { SessionInbox } from "./session-inbox.ts";
import type { SessionsHost } from "./sessions-host.ts";

/** How long the agents of a session whose person asked to be questioned wait for their answer: ten minutes. */
export const QUESTION_WAIT_MS = 10 * 60_000;
/** What an execution is run with, besides what its host gives every session. */
export interface ExecutionOptions {
  /** The session, which the store just started. */
  readonly session: Session;
  /** Absolute path of the test repository the run works in. */
  readonly repository: string;
  /** The inbox of the execution: the messages dropped in it reach the agents of the run. */
  readonly inbox: SessionInbox;
  /** What asks the execution to stop. */
  readonly stop: AbortController;
  /** The steps a person skips. */
  readonly skips: StepSkips;
  /** Aborted by a host that stops without waiting for the execution any longer: what the store does not take is then given up. */
  readonly abandoned: AbortSignal;
  /** Called each time the store took what the execution told: the session gained events. */
  readonly wrote: () => void;
  /** Watches the pages the agents drive, as a person who follows the session sees them. */
  readonly watch: PageWatcher;
}

/**
 * One execution of a session: the run of the engine, plugged into the store of the sessions, from the
 * messages the session was sent while it waited to the end that is written to it.
 *
 * @remarks
 * What the turn of the session asks is the brief of the run, in the environment the session names: the request
 * of a session that opens, and, for one a person resumed, what they ask now with what the turns before did, on
 * the branch they wrote their tests on, as `sessionTurn` tells it. The entries of the journal and the lines of
 * the traces become the events of the session, as `RunThread` of the domain writes them for every host, and are
 * written in the order the run told them. The inbox of the run is the inbox of
 * the execution. The state the run writes at its end gives the result the session is completed with, and the
 * execution of the tests it ran is kept from the report of the runner before the session ends — a store that
 * refuses it is told to the session as a refusal, and leaves its result as it is; a run
 * that stopped before it wrote one — on its configuration or on a prerequisite — leaves its session
 * interrupted, and so does a run that was asked to stop, whatever it wrote.
 *
 * An execution never fails. What the run raises — a port that refuses, an error nothing expected — and a
 * reading of the store that fails are told to the session as a refusal that says why, and the session is
 * interrupted: nothing is left running for a failure.
 */
export class SessionExecution {
  readonly #host: SessionsHost;
  readonly #options: ExecutionOptions;

  /**
   * @param host - What the host of the sessions gives every one of them.
   * @param options - The session, and what its execution is run with.
   */
  constructor(host: SessionsHost, options: ExecutionOptions) {
    this.#host = host;
    this.#options = options;
  }

  /**
   * Runs the session to its end, and tells it to the store.
   *
   * @returns Once the end of the session is written, or the session takes nothing more.
   */
  async run(): Promise<void> {
    const { store, logger, runner, writerPace, now = () => new Date() } = this.#host;
    const { session, repository, inbox, stop, skips, abandoned, wrote } = this.#options;
    const { id, purpose, request, environment, scope, interactive, browser } = session;
    const { browsers, testCatalog } = this.#host;
    const writer = new SessionWriter(store, id, logger, { wrote, lost: () => stop.abort() }, abandoned, writerPace);
    const thread = new RunThread();
    const tell = (line: RunLine | undefined): void => writer.tell(line === undefined ? [] : thread.add(line));
    // A line goes through the text a run writes of it, which is what every host reads a run from.
    const journal = new SessionJournal(id, (entry) => tell(journalLine(JSON.stringify(entry))));
    const kept = new SessionRunStore();
    let result: SessionResult | undefined;
    let failure: string | undefined;
    try {
      // What the person said while the session waited is there before the first agent works, and so is a pause.
      for (const message of await store.pendingMessages(id)) inbox.drop(message);
      inbox.hold(session.paused === true);
      const { brief, branch } = sessionTurn(request, await store.eventsAfter(id, 0));
      // The values saved since the host started are read by this run.
      const env = await environmentOf(this.#host.env);
      await new Run({
        repositoryRoot: repository,
        configuration: this.#host.configuration,
        documents: this.#host.documents,
        memory: this.#host.memory,
        lessons: await this.#host.lessons.list(),
        ...(this.#host.dataRecords === undefined ? {} : { dataRecords: this.#host.dataRecords }),
        domainSettings: await this.#host.domainSettings.list(),
        ...(brief === undefined ? {} : { brief }),
        ...(branch === undefined ? {} : { branch }),
        ...(environment === undefined ? {} : { environment }),
        ...(scope === undefined ? {} : { scope }),
        // A person who asked to be questioned is waited for before the arbiter answers in their place.
        ...(interactive === true ? { questionWaitMs: QUESTION_WAIT_MS } : {}),
        ...(purpose === undefined ? {} : { purpose }),
        // What the person asks goes to the receptionist first, which reads the tests the instance keeps.
        ...(testCatalog === undefined ? {} : { reception: receptionCatalog(testCatalog.catalogs) }),
        // The agents of a session asked from a browser of the instance read it again as they work.
        ...(browser === undefined || browsers === undefined
          ? {}
          : { sharedBrowser: { context: browsers.context.bind(browsers, browser), capture: browsers.capture.bind(browsers, browser) } }),
        env,
        journal,
        follow: (line) => tell(traceLine(JSON.stringify(line))),
        watch: this.#options.watch,
        openInbox: () => inbox,
        store: kept,
        lastVerdicts: () => this.#host.executions.verdicts(),
        openRuntime: (config) => (this.#host.openRuntime ?? liveRuntime)(config, env),
        ...(runner === undefined ? {} : { runner }),
        now,
        stop: stop.signal,
        skips,
      }).run();
      result = kept.result;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    await this.#forget();
    await this.#readTests();
    // A run the configuration or the prerequisites stopped never had its journal kept: what it wrote is all that says why.
    journal.release();
    // The tests the repository had, run before the design, are an execution of their own, kept before that of the end:
    // the last verdict of each test is then that of the end.
    const reports = [kept.referenceReport, kept.report].filter((report) => report !== undefined);
    if (failure === undefined && result !== undefined && !stop.signal.aborted)
      for (const report of reports) {
        const lost = await this.#record(id, repository, report, now);
        if (lost !== undefined) {
          logger.warn(`The execution of the tests of the session ${id} could not be kept: ${lost}`);
          writer.tell([{ at: now().toISOString(), type: "refusal", phase: "summary", text: `The execution of its tests could not be kept: ${lost}` }]);
        }
      }
    if (failure !== undefined) {
      logger.warn(`The session ${id} stopped on a failure: ${failure}`);
      writer.tell([{ at: now().toISOString(), type: "refusal", phase: "summary", text: `The session stopped on a failure, and is interrupted: ${failure}` }]);
    }
    await writer.end(stop.signal.aborted ? undefined : result);
  }

  /** Forgets what was set of the domains the cartography of the session no longer found: what fails is logged, and changes nothing of the session. */
  async #forget(): Promise<void> {
    const { configuration, domainSettings, logger } = this.#host;
    const domains = new KnowledgeDomains(this.#options.repository, configuration, domainSettings);
    await domains.forget().catch((error: unknown) => logger.warn(`The settings of the domains that are gone could not be forgotten: ${String(error)}`));
  }

  /**
   * Reads the tests again, which the session may have written, or changed by the branch it left checked out, and those
   * its designs wrote for the review: what fails is logged, and changes nothing of the session.
   */
  async #readTests(): Promise<void> {
    const { configuration, testCatalog, reviewCatalog, logger } = this.#host;
    const { repository } = this.#options;
    if (testCatalog !== undefined)
      await new RepositoryTests({ repository, configuration, ...testCatalog })
        .refresh()
        .catch((error: unknown) => logger.warn(`The tests could not be read again: ${String(error)}`));
    if (reviewCatalog !== undefined)
      await new DesignedTests({ repository, configuration, catalogs: reviewCatalog })
        .refresh()
        .catch((error: unknown) => logger.warn(`The tests the designs wrote could not be read again: ${String(error)}`));
  }

  /** Keeps the execution of the tests the session ran; @returns why it could not be kept, `undefined` once it is. */
  async #record(id: string, repository: string, report: NonNullable<SessionRunStore["report"]>, now: () => Date): Promise<string | undefined> {
    const { configuration, executions: store, blockCatalog: catalogs } = this.#host;
    try {
      await new ExecutionRecorder({ repository, configuration, store, now, ...(catalogs === undefined ? {} : { catalogs }) }).record(report.path, {
        origin: "design",
        environment: report.environment,
        sessionId: id,
      });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }
}
