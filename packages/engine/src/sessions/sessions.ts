import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { CARDS_FOLDER, runSources } from "@open-qa-stack/agents";
import { setTimeout as pause } from "node:timers/promises";
import {
  DomainRefusedError,
  LaunchRefusedError,
  browserBrief,
  changedUnder,
  navigationBrief,
  resolvedConfig,
  updateRequest,
  UnknownRecordingError,
  UnknownBrowserError,
  UnknownSessionError,
  type Designation,
  type KnowledgeRemap,
  type LaunchRequest,
  type EndedLaunch,
  type LaunchState,
  type ResolvedConfig,
  type TestLaunch,
} from "@open-qa-stack/domain";
import { hasEnded } from "@open-qa-stack/domain/sessions";
import type { MessageReceipt, Project, Session, SessionEvent, SessionMessage, SessionOpening } from "@open-qa-stack/domain/sessions";
import type { SkippableStep } from "@open-qa-stack/domain";
import { LaunchRun } from "../executions/launch-run.ts";
import { liveRuntime } from "../runtime/live-runtime.ts";
import { unmappedEnvironment } from "../knowledge/unmapped.ts";
import { AgentScreens, type AgentScreenListener } from "./agent-screens.ts";
import { EventNotifications } from "./event-notifications.ts";
import { environmentOf } from "../secrets/environment-of.ts";
import { NoRepositoryError } from "./no-repository-error.ts";
import { repositoryProject } from "./repository-project.ts";
import { RunningExecutions } from "./running-executions.ts";
import { SessionEventStream } from "./session-event-stream.ts";
import { StepSkips } from "../run/step-skips.ts";
import { SessionExecution } from "./session-execution.ts";
import { SessionInbox } from "./session-inbox.ts";
import { WaitingSessions } from "./waiting-sessions.ts";
import { DEFAULT_PACE, type SessionsPace } from "./sessions-pace.ts";
import type { SessionsHost } from "./sessions-host.ts";

/**
 * The operations on the sessions of an instance: open one, say something to it, resume it once it ended,
 * interrupt it, read them, and follow what one tells. Whatever shows the sessions — a REST API, a terminal —
 * calls these and holds no rule of its own.
 *
 * @remarks
 * The operations run the sessions in the process that hosts them, by calling the engine: no other process
 * executes for it. The store keeps the truth — the sessions, their events, the messages — and three things
 * live in the memory of the process: the line of the sessions that wait, the registry of the executions that
 * run, and the notifications that wake whoever follows a session once the store took what it gained.
 *
 * One session runs at a time in a process, in the order they were asked for: the next starts when the one
 * that runs ends. A launch of tests, which runs tests of the repository as they are with no agent, takes the
 * same turn: it starts only when no session runs, and the sessions that wait start once it ended.
 *
 * Several processes may reach the same store, a server and commands in terminals: the store is where they
 * meet. A process hosts the sessions it opened, and those alone; it has a name of its own, and beats on its
 * sessions as long as it lives. What another process says to a session is taken by the store, and the host
 * reads it at its next beat; an interruption another process asks for is kept by the store, and the host
 * obeys it at its next beat. A process that only reads or posts — it never started, and opens nothing —
 * hosts nothing, beats on nothing and touches no session of another.
 *
 * A host whose beat is older than the pace allows died. The sessions it left running are interrupted by
 * whichever host beats next, since nothing runs them any more; those it left waiting are taken over by a host
 * that stays, and wait until then.
 *
 * A failure is never left as a session that runs for ever: an execution tells its session why it stopped and
 * interrupts it, and a session the store refuses to start is reported and passed over.
 */
export class Sessions {
  readonly #host: SessionsHost;
  readonly #pace: SessionsPace;
  /** What names this process among those that host sessions on the same store. */
  readonly #identity = `host-${randomUUID()}`;
  readonly #waiting = new WaitingSessions();
  readonly #executions = new RunningExecutions();
  readonly #notifications = new EventNotifications();
  readonly #screens = new AgentScreens();
  /** The launch of tests that runs in this process, with what settles once it ended; `undefined` when none runs. */
  #launching: { readonly run: LaunchRun; readonly ended: Promise<void> } | undefined;
  /** The last launch of tests that ended in this process; `undefined` until one did. */
  #launched: LaunchState["last"];
  /** The startup under way or done; `undefined` until it is asked for, and again when it failed. */
  #started: Promise<void> | undefined;
  /** Whether the startup went to its end: the knowledge is mapped by a host that started alone. */
  #ready = false;
  #stopping = false;
  /** Aborted when the host stops: it beats no more. */
  readonly #beating = new AbortController();
  /** The beats under way, which end once the host stopped; `undefined` until the host started. */
  #beats: Promise<void> | undefined;
  /** Whether the last beat failed: a store that does not answer is reported once, not at each beat. */
  #missed = false;
  /** Aborted when the host stopped without the execution under way having ended: what it still writes is given up when the store fails. */
  readonly #abandoned = new AbortController();

  /** @param host - Where the sessions are kept, and what their runs work with. */
  constructor(host: SessionsHost) {
    this.#host = host;
    this.#pace = host.pace ?? DEFAULT_PACE;
    // A source added waits for no session: its knowledge is mapped as soon as the revision that adds it is recorded here.
    if (host.mapsKnowledge === true) host.configuration.whenRecorded(() => void (this.#ready ? this.#mapWhenNeeded() : undefined));
  }

  /**
   * Starts hosting sessions: the configuration is brought in step with the file of the test repository, the
   * project it names is saved to the store, the sessions a host
   * that died left running are interrupted, those it left waiting are taken over when this host stays, and
   * started in the order they were asked for, one at a time. The process beats from then on.
   *
   * @remarks
   * The startup is done once. One that failed — the store did not answer — is done again when it is asked
   * for again, which opening a session does: a host whose store comes back needs no restart.
   *
   * @returns Once the store is in order and the first session that waited is started; the sessions run afterwards.
   * @throws What the store raises when it cannot be read or written.
   */
  start(): Promise<void> {
    this.#started ??= this.#recover().then(
      () => {
        this.#ready = true;
        // A host that maps the knowledge maps what waits for it, which another process may have left so.
        if (this.#host.mapsKnowledge === true) void this.#mapWhenNeeded();
      },
      (error: unknown) => {
        this.#started = undefined;
        throw error;
      },
    );
    return this.#started;
  }

  /**
   * Stops hosting the sessions: no other session starts, the one that runs is asked to stop, and its end is
   * awaited for a time.
   *
   * @param withinMs - How long the execution under way is given to end and have its session told interrupted, in milliseconds.
   * @returns Whether nothing is left running: `false` when the execution did not end in time. It is then left
   * to end by itself, and no longer insists when the store, which its host closes, refuses a write: its
   * session may stay `running` in the store until another host interrupts it. The beats of the process are
   * withdrawn, so that the sessions it still hosts — one that did not end, those that waited — are seen as
   * left at once.
   */
  async stop(withinMs: number): Promise<boolean> {
    this.#stopping = true;
    this.#beating.abort();
    const running = this.#executions.all();
    for (const { stop } of running) stop.abort();
    // A launch of tests is not stopped: it is waited for as an execution is.
    const ended = Promise.all([...running.map((execution) => execution.ended), this.#launching?.ended]).then(() => true);
    const bound = new AbortController();
    const late = pause(withinMs, false, { signal: bound.signal }).catch(() => false);
    const inTime = await Promise.race([ended, late]);
    // The wait is given up once it is settled: no timer outlives the stop.
    bound.abort();
    if (!inTime) this.#abandoned.abort();
    await this.#withdraw();
    return inTime;
  }

  /**
   * @returns The project of the instance: for a host that has a test repository, named after it with the
   * applications of the revision in force, so that a change of the configuration names them at once; for one
   * that has none, as the store keeps it.
   */
  async project(): Promise<Project> {
    const { repository, configuration, store } = this.#host;
    if (repository === undefined) return store.project();
    return repositoryProject(repository, (await configuration.view()).revision?.document);
  }

  /**
   * Launches tests of the repository as they are, with no agent: they run in this process, when no session runs.
   *
   * @param request - The files of tests, and the environment they run against.
   * @returns The launch, which runs; its execution is kept once it ended, as {@link launches} then says.
   * @throws {@link NoRepositoryError} when the host has no test repository to run them in.
   * @throws `LaunchRefusedError` when a session or another launch runs, when the host stops, or when the environment is not one the configuration declares.
   * @throws `NoConfigurationError` or `InvalidConfigurationError` when the configuration in force is missing or not valid.
   */
  async launch(request: LaunchRequest): Promise<TestLaunch> {
    const { repository, configuration, executions, runner, now = () => new Date() } = this.#host;
    if (repository === undefined) throw new NoRepositoryError();
    const busy = (): void => {
      if (this.#launching !== undefined) throw new LaunchRefusedError("Tests launched already run: launch these once they ended.");
      if (this.#executions.all().length > 0) throw new LaunchRefusedError("A session runs its tests: launch these once it ended.");
      if (this.#stopping) throw new LaunchRefusedError("The instance stops: launch the tests once it started again.");
    };
    busy();
    const env = await environmentOf(this.#host.env);
    const openRuntime = (config: ResolvedConfig) => (this.#host.openRuntime ?? liveRuntime)(config, env);
    const ready = await LaunchRun.ready(
      {
        repository,
        configuration,
        store: executions,
        env,
        now,
        openRuntime,
        ...(runner === undefined ? {} : { runner }),
        ...(this.#host.blockCatalog === undefined ? {} : { catalogs: this.#host.blockCatalog }),
      },
      request,
    );
    // Something may have started while the configuration was read.
    busy();
    const ended = ready
      .run()
      .then(async (end) => {
        this.#launched = end;
        if (end.failure !== undefined) this.#host.logger.warn(`The tests launched at ${end.startedAt} kept no execution: ${end.failure}`);
        else await this.#bringUpToDate(end);
      })
      .finally(() => {
        this.#launching = undefined;
        void this.#startNext(repository);
      });
    this.#launching = { run: ready, ended };
    return ready.launch;
  }

  /**
   * Maps the knowledge again, on demand: drops the card of the source named, and the domains it found, or those of
   * every source of the environment mapped, then opens a session that maps the knowledge, which reads again what has no card — unless one waits or
   * runs already, which it then says, dropping nothing.
   *
   * @param source - The identifier of a source of the configuration in force; every source when none is named.
   * @returns The session opened, the session that maps already, or that no such source is declared.
   * @throws {@link NoRepositoryError} when the host has no test repository, which holds the cards.
   * @throws `NoConfigurationError` when no configuration is in force.
   */
  async remap(source?: string): Promise<KnowledgeRemap> {
    const { repository, configuration, store } = this.#host;
    if (repository === undefined) throw new NoRepositoryError();
    const busy = (await store.sessions()).find((session) => session.purpose === "map" && !hasEnded(session.state));
    if (busy !== undefined) return { state: "busy", session: busy };
    const config = resolvedConfig((await configuration.current()).document);
    // The schema asks each application for an environment, and the configuration for an application: the first is mapped.
    const environment = config.applications[0]!.environments[0]!.name;
    const declared = runSources(config, environment).map(({ id }) => id);
    if (source !== undefined && !declared.includes(source)) return { state: "unknown", source };
    const cards = join(repository, config.repository.knowledgeDir, CARDS_FOLDER);
    // A card, and the folder of the domains it found, which the session writes again.
    const dropped = (source === undefined ? declared : [source]).flatMap((id) => [join(cards, `${id}.json`), join(cards, id)]);
    await Promise.all(dropped.map((path) => rm(path, { recursive: true, force: true })));
    return { state: "opened", session: await this.#line((lined) => lined.ask({ purpose: "map", environment }, this.#identity)) };
  }

  /**
   * Opens the session that brings up to date the tests of a launch the analyst read as failing because the application
   * changed on purpose, unless a person qualified them otherwise: it repairs them, and they wait in the review as
   * updates. It waits its turn behind the launch; one that cannot be opened is told in the log.
   */
  async #bringUpToDate(end: EndedLaunch): Promise<void> {
    // The launch kept its execution just before.
    const changed = changedUnder((await this.#host.executions.get(end.execution!))!.results);
    if (changed.length === 0) return;
    await this.open({ request: updateRequest(changed), environment: end.environment }).catch((error: unknown) =>
      this.#host.logger.warn(
        `The tests the application changed under could not be brought up to date: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
  }

  /** @returns The launch of tests that runs in this process with how far it went, and the last one that ended in it. */
  async launches(): Promise<LaunchState> {
    const last = this.#launched === undefined ? {} : { last: this.#launched };
    const running = this.#launching?.run;
    if (running === undefined) return last;
    const progress = await running.progress();
    return { running: { ...running.launch, ...(progress === undefined ? {} : { progress }) }, ...last };
  }

  /** @returns Every session, the latest opened first. */
  sessions(): Promise<Session[]> {
    return this.#host.store.sessions();
  }

  /**
   * @param id - The identifier of a session.
   * @returns The session as it is now.
   * @throws `UnknownSessionError` when there is no such session.
   */
  async session(id: string): Promise<Session> {
    const session = await this.#host.store.session(id);
    if (session === undefined) throw new UnknownSessionError(id);
    return session;
  }

  /**
   * Follows the pages the agents of a session drive, as rrweb records them, while its run goes on in this process.
   *
   * @param id - The identifier of the session.
   * @param listener - Who is told each event, from the page of each application whole; then the end of the run. A
   * session that runs in another process is told `elsewhere` alone: its pages are driven where this one does not see them.
   * @returns What stops following.
   * @throws {@link UnknownSessionError} when the store keeps no session under the identifier.
   */
  async screen(id: string, listener: AgentScreenListener): Promise<() => void> {
    const session = await this.session(id);
    if (hasEnded(session.state)) {
      listener({ kind: "ended" });
      return () => undefined;
    }
    if (session.state === "running" && this.#executions.find(id) === undefined) {
      listener({ kind: "elsewhere" });
      return () => undefined;
    }
    return this.#screens.follow(id, listener);
  }

  /**
   * Tells how a test finds an element of a page the agents of a session drive, which a person who follows them
   * designates, to comment on it.
   *
   * @param id - The identifier of the session.
   * @param application - The application of the page.
   * @param generation - The generation of the document the person saw.
   * @param node - The node of the element in that document.
   * @returns Where the page is, with the element and its locator when a locator tells it apart.
   * @throws {@link BrowsingRefusedError} when the agents have no page of the application open in this process, the
   * person saw a document past, or the element is no longer on the page.
   */
  designate(id: string, application: string, generation: number, node: number): Promise<Designation> {
    return this.#screens.designate(id, application, generation, node);
  }

  /**
   * Gives the events of a session to follow.
   *
   * @param id - The identifier of the session.
   * @param after - The rank of the last event already known; 0 for every event.
   * @returns The events after that rank, then each new one as it happens, until the session ended: they are
   * read from the moment they are subscribed to. A session another process hosts is read again from the store
   * at the pace of the process, since nothing here is told what that process writes.
   * @throws `UnknownSessionError` when there is no such session.
   */
  async events(id: string, after: number): Promise<SessionEventStream> {
    await this.session(id);
    const here = this.#executions.find(id) !== undefined || this.#waiting.has(id);
    return new SessionEventStream(this.#host.store, this.#notifications, id, after, here ? undefined : this.#pace.followMs);
  }

  /**
   * @param id - The identifier of a session.
   * @returns The thread of the session so far: every event it holds, in the order of their ranks.
   * @throws `UnknownSessionError` when there is no such session.
   */
  async thread(id: string): Promise<SessionEvent[]> {
    await this.session(id);
    return this.#host.store.eventsAfter(id, 0);
  }

  /**
   * Opens a session: it is asked of the store, then runs at once when no other does, and waits its turn otherwise.
   *
   * @param opening - What to test, and where.
   * @returns The session: `running` when it started at once, `queued` when it waits.
   * @throws {@link NoRepositoryError} when the host has no test repository to run it in.
   * @throws `DomainRefusedError` when it is kept to a domain that is excluded.
   * @throws `UnknownRecordingError` when it starts from a navigation recorded that the host does not keep: one that
   * does is told to the agents after the request, as `navigationBrief` writes it, apart from the words of the person.
   * @throws `UnknownBrowserError` and `BrowsingRefusedError` when it is asked from a browser the host has not open, or
   * from an element no longer on its page: a browser it has open is shown to the agents after the request, as
   * `browserBrief` writes it, and the session works in its environment unless the opening names another.
   * @throws What the store raises when it cannot take the session.
   */
  async open(opening: SessionOpening): Promise<Session> {
    const asked = opening.scope?.domains ?? [];
    const excluded = asked.length === 0 ? [] : (await this.#host.domainSettings.list()).filter((setting) => setting.excluded && asked.includes(setting.id));
    if (excluded.length > 0)
      throw new DomainRefusedError(
        `The session is kept to what is excluded, ${excluded.map(({ id }) => id).join(", ")}: take it back in the discovery, or leave it out.`,
      );
    const { recording: id, step, ...opened } = opening;
    const { browser } = opened;
    let told: typeof opened = opened;
    const contexts: string[] = [];
    if (id !== undefined) {
      const recording = await this.#host.recordings?.get(id);
      if (recording === undefined) throw new UnknownRecordingError(id);
      contexts.push(navigationBrief(recording, step));
    }
    if (browser !== undefined) {
      if (this.#host.browsers === undefined) throw new UnknownBrowserError(browser.id);
      const context = await this.#host.browsers.context(browser.id, browser.element);
      told = { environment: context.environment, ...told };
      contexts.push(browserBrief(context));
    }
    const shown = contexts.length === 0 ? told : { ...told, context: contexts.join("\n\n") };
    return this.#line((store) => store.ask(shown, this.#identity));
  }

  /**
   * Resumes a session that ended with something more the person says to it: the store takes it as what is asked
   * of a new turn, and the session runs that turn at once when no other does, and waits its turn otherwise.
   *
   * @remarks
   * The run of the turn is asked what the person says now, with what the turns before did, and goes on with the
   * branch their tests are on. The process that resumes the session hosts it from then on, as the one that opens a
   * session does.
   *
   * @param id - The identifier of the session.
   * @param message - What the person asks of the new turn.
   * @returns The session: `running` when its turn started at once, `queued` when it waits.
   * @throws {@link NoRepositoryError} when the host has no test repository to run it in.
   * @throws `UnknownSessionError` when there is no such session, `SessionStateError` when it goes on: it takes a message instead.
   */
  resume(id: string, message: SessionMessage): Promise<Session> {
    return this.#line(async (store) => {
      const resumed = await store.resume(id, message.text, this.#identity);
      this.#notifications.notify(id);
      return resumed;
    });
  }

  /**
   * Says something to a session that goes on: the store takes the message, which numbers it and tells it in
   * the thread of the session, then the message is dropped in the inbox of the execution of the session.
   *
   * @remarks
   * A session that waits has no execution yet: its message stays in the store, and its execution is given it
   * when it starts. A session another process runs has its execution there: the message stays in the store,
   * and that process reads it at its next beat.
   *
   * @param id - The identifier of the session.
   * @param message - What the person says to the agents.
   * @returns The receipt, which numbers the message: the events of the session tell its delivery later.
   * @throws `UnknownSessionError` when there is no such session, `SessionEndedError` when it no longer goes on.
   */
  async say(id: string, message: SessionMessage): Promise<MessageReceipt> {
    const receipt = await this.#host.store.say(id, message.text);
    this.#executions.find(id)?.inbox.drop({ number: receipt.number, text: message.text });
    this.#notifications.notify(id);
    return receipt;
  }

  /**
   * Interrupts a session that goes on. One that runs here is asked to stop: its agents refuse to go on, its
   * run ends by itself, and the session is then told interrupted. One that waits is interrupted at once. One
   * that another process runs has its interruption kept by the store, which that process obeys at its next
   * beat — unless it died, in which case the session is interrupted at once.
   *
   * @param id - The identifier of the session.
   * @throws `UnknownSessionError` when there is no such session, `SessionEndedError` when it had already ended.
   */
  async interrupt(id: string): Promise<void> {
    const running = this.#executions.find(id);
    if (running !== undefined) {
      // Agents held would wait for ever: they go on, to find that they are to stop.
      running.inbox.hold(false);
      return running.stop.abort();
    }
    await this.#host.store.requestInterruption(id, this.#pace.silentAfterMs);
    this.#waiting.remove(id);
    this.#notifications.notify(id);
  }

  /**
   * Skips a step of a session that goes on: the run stops it while it runs, or leaves it out when it comes. The store
   * keeps it, so that whichever process runs the session obeys it — this one at once, another at its next beat —, and a
   * session that waits starts with it skipped.
   *
   * @param id - The identifier of the session.
   * @param step - The step to skip.
   * @returns The session, as it is now.
   * @throws `UnknownSessionError` when there is no such session, `SessionEndedError` when it no longer goes on.
   */
  async skip(id: string, step: SkippableStep): Promise<Session> {
    const session = await this.#host.store.skip(id, step);
    this.#executions.find(id)?.skips.skip(step);
    this.#notifications.notify(id);
    return session;
  }

  /**
   * Holds the agents of a session that goes on between two actions, or lets them go on: each waits before its next
   * action. The store keeps it, so that whichever process runs the session obeys it — this one at once, another at
   * its next beat —, and a session that waits starts held. A session that ends, or is resumed, is held no more.
   *
   * @param id - The identifier of the session.
   * @param paused - Whether its agents are held.
   * @returns The session, as it is now.
   * @throws `UnknownSessionError` when there is no such session, `SessionEndedError` when it no longer goes on.
   */
  async pause(id: string, paused: boolean): Promise<Session> {
    const session = await this.#host.store.pause(id, paused);
    this.#executions.find(id)?.inbox.hold(paused);
    this.#notifications.notify(id);
    return session;
  }

  /**
   * Has the store put a session in line for this host, then starts it when no other runs.
   *
   * @param ask - What the store is asked, which gives the session that waits.
   * @returns The session: `running` when it started at once, `queued` when it waits.
   */
  async #line(ask: (store: SessionsHost["store"]) => Promise<Session>): Promise<Session> {
    const { repository, store } = this.#host;
    if (repository === undefined) throw new NoRepositoryError();
    await this.start();
    const asked = await ask(store);
    this.#waiting.add(asked.id);
    const started = await this.#startNext(repository);
    return started?.id === asked.id ? started : asked;
  }

  /**
   * Opens a session that maps the knowledge when a source of the configuration in force has no card yet, or no knowledge base
   * puts the cards together, unless one waits or runs already. What prevents it — the store, a test repository that
   * cannot be read — is logged: the next revision, or the next start, tries again.
   */
  async #mapWhenNeeded(): Promise<void> {
    const { repository, configuration, store, logger } = this.#host;
    if (repository === undefined || this.#stopping) return;
    try {
      const revision = (await configuration.view()).revision;
      if (revision === undefined) return;
      const environment = await unmappedEnvironment(resolvedConfig(revision.document), repository);
      if (environment === undefined) return;
      if ((await store.sessions()).some((session) => session.purpose === "map" && !hasEnded(session.state))) return;
      await this.#line((lined) => lined.ask({ purpose: "map", environment }, this.#identity));
    } catch (error) {
      logger.warn(`The knowledge is not mapped: ${(error as Error).message}`);
    }
  }

  /**
   * Brings the configuration in step with the file of the test repository, saves the project it names, puts the
   * store in order after whatever hosts died, starts the first session that waits, and beats from then on.
   */
  async #recover(): Promise<void> {
    const { store, repository } = this.#host;
    if (repository !== undefined) await store.saveProject(repositoryProject(repository, (await this.#host.configuration.inForce())?.document));
    await this.#tidy();
    this.#beats = this.#beat();
  }

  /**
   * Sees to the sessions a host that died left: those that ran are interrupted, and those that waited are
   * lined up here when this host stays and has a test repository to run them in.
   */
  async #tidy(): Promise<void> {
    const { store, repository, takesOver, logger } = this.#host;
    const { silentAfterMs } = this.#pace;
    const left = await store.abandonSilent(silentAfterMs);
    if (left.length > 0)
      logger.warn(`${left.length} ${left.length === 1 ? "session was" : "sessions were"} left running by a process that stopped, and interrupted.`);
    for (const id of left) this.#notifications.notify(id);
    if (!takesOver || repository === undefined) return;
    for (const id of await store.takeOver(this.#identity, silentAfterMs)) this.#waiting.add(id);
    await this.#startNext(repository);
  }

  /** Beats at the pace of the process until the host stops. */
  async #beat(): Promise<void> {
    const { signal } = this.#beating;
    for (;;) {
      await pause(this.#pace.beatMs, undefined, { signal }).catch(() => undefined);
      if (signal.aborted) return;
      await this.#meet();
    }
  }

  /**
   * Meets the other processes in the store, once: tells that this one is alive, sees to what a dead host
   * left, hands each execution the messages its session was sent, holds or lets go on the agents of each as
   * its session is paused or not, and stops those whose interruption was asked for.
   *
   * @remarks
   * A message said in this process was dropped in its inbox already: the inbox takes a message once. A store
   * that does not answer is reported once, and met again at the next beat.
   */
  async #meet(): Promise<void> {
    const { store, logger } = this.#host;
    try {
      await store.beat(this.#identity);
      await this.#tidy();
      const asked = new Set(await store.interruptionRequests(this.#identity));
      const paused = new Set(await store.pausedSessions(this.#identity));
      const skipped = new Map((await store.skipRequests(this.#identity)).map(({ id, steps }) => [id, steps]));
      for (const [id, { inbox, stop, skips }] of this.#executions.entries()) {
        for (const step of skipped.get(id) ?? []) skips.skip(step);
        for (const message of await store.pendingMessages(id)) inbox.drop(message);
        inbox.hold(paused.has(id) && !asked.has(id));
        if (asked.has(id)) stop.abort();
      }
      if (this.#missed) logger.log("The store answers again: the sessions of this process are seen alive.");
      this.#missed = false;
    } catch (error) {
      if (!this.#missed) logger.warn(`The store does not answer the beat of this process, which is made again: ${(error as Error).message}`);
      this.#missed = true;
    }
  }

  /** Withdraws the beats of a host that started, once the beat under way is over: nothing dates its sessions afterwards. */
  async #withdraw(): Promise<void> {
    if (this.#beats === undefined) return;
    await this.#beats;
    await this.#host.store.release(this.#identity).catch((error: unknown) => {
      this.#host.logger.warn(`The sessions of this process stay as its last beat left them: ${(error as Error).message}`);
    });
  }

  /**
   * Starts the session that waited the longest, when none runs and the host does not stop.
   *
   * @remarks
   * The execution enters the registry before anything is awaited: whatever is asked meanwhile finds that a
   * session runs. It leaves the registry when it ended, and the next session then starts.
   *
   * @param repository - The test repository the session runs in.
   * @returns The session started; `undefined` when none was: one runs already, tests launched run, none waits, or the store refused.
   */
  #startNext(repository: string): Promise<Session | undefined> {
    const id = this.#stopping || this.#executions.all().length > 0 || this.#launching !== undefined ? undefined : this.#waiting.next();
    if (id === undefined) return Promise.resolve(undefined);
    const inbox = new SessionInbox();
    const stop = new AbortController();
    const skips = new StepSkips();
    const wrote = (): void => this.#notifications.notify(id);
    const started = this.#begin(id);
    const ended = started
      .then(async (session) => {
        if (session === undefined) return;
        // The steps a person skipped while the session waited are skipped when they come.
        for (const step of session.skipped ?? []) skips.skip(step);
        const watch = this.#screens.watcher(id);
        await new SessionExecution(this.#host, { session, repository, inbox, stop, skips, abandoned: this.#abandoned.signal, wrote, watch }).run();
        this.#host.logger.log(`The session ${id} is over.`);
      })
      .finally(() => {
        this.#executions.remove(id);
        this.#screens.end(id);
        // Whoever follows the session reads its end, also when another process wrote it.
        this.#notifications.notify(id);
      })
      .then(() => void this.#startNext(repository));
    this.#executions.add(id, { inbox, stop, skips, ended });
    return started;
  }

  /**
   * Has the store start a session.
   *
   * @returns The session, now running; `undefined` when the store refused, which is reported: the session was
   * interrupted while it waited, or the store does not answer and keeps it `queued` for a host that stays.
   */
  async #begin(id: string): Promise<Session | undefined> {
    try {
      const session = await this.#host.store.start(id, this.#identity);
      this.#host.logger.log(`The session ${id} starts.`);
      this.#notifications.notify(id);
      return session;
    } catch (error) {
      this.#host.logger.warn(`The session ${id} does not start: ${(error as Error).message}`);
      return undefined;
    }
  }
}
