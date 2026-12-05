import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type Account,
  BrowsingRefusedError,
  DEFAULT_REPOSITORY,
  UnknownBrowserError,
  UnknownRecordingError,
  type BrowserContext,
  markedSteps,
  replayActionOf,
  cutSteps,
  type ConfigurationQueries,
  type DesignatedNode,
  type Designation,
  type Gesture,
  type Given,
  type RecordedStep,
  type Recording,
  type Replay,
  type RecordingStorePort,
  type RecordingSummary,
  type SharedBrowser,
  type StepAction,
  type StepMark,
  tracedSteps,
  type TracedAction,
  type TracedTab,
} from "@open-qa-stack/domain";
import { SharedPages, traceActions, type ActedOn } from "@open-qa-stack/tools";
import type { EnvironmentSource } from "../ports/environment-source.ts";
import { BrowsingSession, type BrowsingListener } from "./browsing-session.ts";

/** How long a gesture and a navigation wait, in milliseconds. */
export const GESTURE_TIMEOUT_MS = 10_000;

/** What the shared browsers work with. */
export interface SharedBrowsersOptions {
  /** Absolute path of the test repository, under whose folder of state the traces of the recordings are written; `undefined` for a host that has none. */
  readonly repository: string | undefined;
  /** What tells the revision in force of the configuration, which declares the applications. */
  readonly configuration: ConfigurationQueries;
  /** Where the recordings are kept. */
  readonly recordings: RecordingStorePort;
  /** The environment that holds the credentials of the test accounts, read as each is typed: that of the process, completed with the values saved in the settings. */
  readonly env: EnvironmentSource;
  /** The browser that holds the pages; Chromium, started with the first page, by default. */
  readonly pages?: SharedPages;
  /** How long a gesture waits, in milliseconds. */
  readonly timeoutMs?: number;
  /** What reads the actions of a run from the archive of its trace; the bundle of Playwright by default. */
  readonly readTrace?: (file: string) => Promise<TracedAction[]>;
  readonly newId?: () => string;
  readonly now?: () => Date;
}

/**
 * The operations on the browsers of the instance a person drives from the console: open one on an application, follow
 * what it shows, act on it, record a navigation, and read the recordings kept. Whatever shows them — a REST API, a
 * terminal — calls them and holds no rule of its own.
 *
 * @remarks
 * One browser of the instance holds every page, each in a context of its own; it starts with the first page. What a page
 * shows is told as rrweb records it, and a new follower is told the page whole again. The browsers open are held in
 * the memory of the process, which closes them when it stops. A recording keeps its steps in the database, once it
 * stops, and the Playwright trace of the page while it ran in `<stateDir>/recordings/<id>.zip` of the test repository.
 */
export class SharedBrowsers {
  readonly #options: Required<Omit<SharedBrowsersOptions, "repository">> & Pick<SharedBrowsersOptions, "repository">;
  readonly #open = new Map<string, BrowsingSession>();

  /** @param options - The configuration, the store of the recordings, the credentials and the browser. */
  constructor(options: SharedBrowsersOptions) {
    this.#options = { pages: new SharedPages(), timeoutMs: GESTURE_TIMEOUT_MS, readTrace: traceActions, newId: randomUUID, now: () => new Date(), ...options };
  }

  /**
   * Opens a browser on the user interface of an application in one of its environments.
   *
   * @returns The browser, its page loaded.
   * @throws {@link BrowsingRefusedError} when the configuration in force declares no such application or environment,
   * the environment has no user interface, or it does not load.
   */
  async open(application: string, environment: string): Promise<SharedBrowser> {
    const uiUrl = await this.#uiUrl(application, environment);
    const session = new BrowsingSession({ id: this.#options.newId(), application, environment, openedAt: this.#at() }, uiUrl);
    const page = await this.#options.pages.open(uiUrl, (event, generation) => session.tell({ kind: "page", generation, event }), this.#options.timeoutMs);
    session.opened(page, await page.where());
    this.#open.set(session.view().id, session);
    return session.view();
  }

  /** @returns The browsers open, the first opened first. */
  list(): SharedBrowser[] {
    return [...this.#open.values()].map((session) => session.view());
  }

  /**
   * Follows what a browser shows: its page is recorded whole again, so that the follower can show it from now on.
   *
   * @param listener - Told each event, in order, until the browser closes or the follower leaves.
   * @returns What stops following.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier.
   */
  async follow(id: string, listener: BrowsingListener): Promise<() => void> {
    const session = this.#session(id);
    const leave = session.follow(listener);
    await session.page.resync();
    return leave;
  }

  /**
   * Does what a person did on a browser, and adds its step to the recording that runs.
   *
   * @returns The browser, where its page is now.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link BrowsingRefusedError} when
   * the gesture cannot be done: a node of a page that changed since, an account the application does not declare, a
   * credential not set, an address that is none, an element that does not take it, or what is expected with no
   * recording to keep it.
   */
  async act(id: string, gesture: Gesture): Promise<SharedBrowser> {
    const session = this.#session(id);
    const { page } = session;
    let done: ActedOn;
    let action: StepAction | undefined;
    switch (gesture.kind) {
      case "click":
        done = await page.click(gesture.generation, gesture.node);
        action = { kind: "click", ...done };
        break;
      case "select":
        done = await page.select(gesture.generation, gesture.node, gesture.value);
        action = { kind: "select", ...done, value: gesture.value };
        break;
      case "expect": {
        if (session.recording === undefined)
          throw new BrowsingRefusedError("Nothing is recorded: start a recording to keep what the page is expected to show.");
        const expected = await page.expectation(gesture.generation, gesture.node);
        done = expected;
        action = { kind: "expect", ...(expected.locator === undefined ? {} : { locator: expected.locator }), shown: expected.shown };
        break;
      }
      case "credential": {
        const { variable, value } = await this.#credential(session.view().application, gesture.account, gesture.field);
        done = await page.fill(gesture.generation, gesture.node, value);
        action = { kind: "credential", ...done, variable };
        break;
      }
      case "type": {
        const typed = await page.type(gesture.text);
        done = typed;
        action =
          typed.locator === undefined
            ? { kind: "type", text: gesture.text }
            : { kind: "fill", locator: typed.locator, ...(typed.value === undefined ? {} : { value: typed.value }) };
        break;
      }
      case "press":
        done = await page.press(gesture.key);
        action = { kind: "press", key: gesture.key };
        break;
      case "scroll":
        await page.scroll(gesture.x, gesture.y);
        done = { page: await page.where() };
        break;
      case "goto":
        done = await page.goto(gesture.url);
        action = { kind: "goto", url: done.page.url };
        break;
      default:
        done = await page.history(gesture.kind);
        action = { kind: gesture.kind };
    }
    session.moved(done.page, this.#at(), action);
    return session.view();
  }

  /**
   * Replays a recording on a browser of its application, in any of its environments, step by step, as a test does: by
   * the locators of the elements, with the values recorded and those of the variables that hold the secrets. A step on
   * the tab of another application is done on a tab of the browser opened on its user interface in the same
   * environment, as a test of several applications does; the tabs are closed once the replay ends, and the person
   * following the browser is shown its page alone. The steps are not added to the recording the browser keeps, if it
   * keeps one.
   *
   * @param id - The identifier of the browser.
   * @param recordingId - The identifier of the recording.
   * @returns The steps done, until the one that could not be, with why.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link UnknownRecordingError} when
   * no recording is kept under its own; {@link BrowsingRefusedError} when the recording is of another application.
   */
  async replay(id: string, recordingId: string): Promise<Replay> {
    const session = this.#session(id);
    const { steps, application } = await this.recording(recordingId);
    const shown = session.view().application;
    if (application !== shown)
      throw new BrowsingRefusedError(`The recording is of ${application}, and this browser shows ${shown}: open a browser on ${application} to replay it.`);
    const env = await this.#options.env.current();
    const valueOf = (given: Given) => {
      if ("value" in given) return given.value;
      const value = env[given.variable] ?? "";
      if (value === "") throw new BrowsingRefusedError(`The variable ${given.variable} is not set: give it its value in the settings, then replay.`);
      return value;
    };
    const { environment } = session.view();
    const revision = await this.#options.configuration.inForce();
    // A step on the tab of another application is done on its user interface in the environment of the browser.
    const tabOf = ({ number, application: other }: RecordedStep) => {
      if (other === undefined) return undefined;
      // The browser opened on a configuration in force, which stays one.
      const uiUrl = revision!.document.applications.find(({ id }) => id === other)?.environments.find(({ name }) => name === environment)?.uiUrl;
      if (uiUrl === undefined)
        throw new BrowsingRefusedError(
          `Step ${number} is done on the tab of ${other}, which has no address of its user interface in ${environment}: give it one in the configuration, then replay.`,
        );
      return uiUrl;
    };
    try {
      for (const step of steps)
        try {
          const tab = tabOf(step);
          const where = await session.page.replay(replayActionOf(step), valueOf, tab);
          // The person following the browser is shown its page, not the tabs.
          if (tab === undefined) session.moved(where, this.#at(), undefined);
        } catch (failure) {
          if (!(failure instanceof BrowsingRefusedError)) throw failure;
          return { browser: session.view(), replayed: step.number - 1, of: steps.length, failure: { step: step.number, reason: failure.message } };
        }
      return { browser: session.view(), replayed: steps.length, of: steps.length };
    } finally {
      await session.page.closeTabs();
    }
  }

  /**
   * Tells how a test finds an element a person designated on a browser, without acting on it: what the people of the
   * project forbid the agents is designated so.
   *
   * @returns Where the page is, and the element as a test finds it, when a locator tells it apart.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link BrowsingRefusedError} when
   * the node is of a page that changed since, or no longer on it.
   */
  async designate(id: string, generation: number, node: number): Promise<Designation> {
    return this.#session(id).page.designate(generation, node);
  }

  /**
   * A screenshot of what the page of a browser shows, the fields of passwords masked.
   *
   * @param id - The identifier of the browser.
   * @returns The screenshot, a PNG image.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier.
   */
  async capture(id: string): Promise<Uint8Array> {
    return this.#session(id).page.capture();
  }

  /**
   * Tells what the agents are shown of a browser a person asks them something from: its application, where its page
   * is, the element the person designated on it, when they did, and what the page shows.
   *
   * @param id - The identifier of the browser.
   * @param element - The element designated, by its node in the generation the person saw; none for the page whole.
   * @returns The browser, as the agents are shown it.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link BrowsingRefusedError} when
   * the node is of a page that changed since, or no longer on it.
   */
  async context(id: string, element?: DesignatedNode): Promise<BrowserContext> {
    const session = this.#session(id);
    const { application, environment } = session.view();
    const { page, ...designated } = await (element === undefined
      ? session.page.where().then((where) => ({ page: where }))
      : session.page.designate(element.generation, element.node));
    return { application, environment, page, ...(element === undefined ? {} : { designated }), snapshot: await session.page.snapshot() };
  }

  /**
   * Starts to record what a person does on a browser: its first step opens the page where it is.
   *
   * @returns The browser, with its recording.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link BrowsingRefusedError} when it records already.
   */
  async startRecording(id: string): Promise<SharedBrowser> {
    const session = this.#session(id);
    if (session.recording !== undefined) throw new BrowsingRefusedError("This browser records already: stop its recording before starting another.");
    if (this.#options.repository === undefined)
      throw new BrowsingRefusedError(
        "The instance was started without a test repository, which keeps the traces of the recordings: start it with one to record.",
      );
    await session.page.startTrace();
    session.startRecording(this.#options.newId(), this.#at());
    return session.view();
  }

  /**
   * Stops the recording of a browser, and keeps it with its trace.
   *
   * @returns The recording kept.
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier; {@link BrowsingRefusedError} when it records nothing.
   */
  async stopRecording(id: string): Promise<Recording> {
    const session = this.#session(id);
    const running = session.recording;
    if (running === undefined) throw new BrowsingRefusedError("This browser records nothing: start a recording first.");
    const { application, environment } = session.view();
    const recording: Recording = { id: running.id, application, environment, startedAt: running.startedAt, stoppedAt: this.#at(), steps: running.steps };
    session.stopRecording();
    await session.page.stopTrace(await this.#tracePath(running.id, true));
    await this.#options.recordings.add(recording);
    return recording;
  }

  /**
   * Keeps as a recording what a run of a test did, from the Playwright trace the run kept: it is replayed, asked from
   * and made a block of as a navigation a person recorded.
   *
   * @remarks
   * The application and the environment of the recording are those whose user interface the first page of the run
   * opened. What the run did on a page of another application is kept as steps on the tab of that application, as a
   * journey does them, which a replay and a block refuse. The trace is kept as that of the recording.
   *
   * @param trace - The archive of the trace of the run.
   * @returns The recording kept.
   * @throws {@link BrowsingRefusedError} saying what to do, for an instance without a test repository, a trace that
   * cannot be read, a page of no application the configuration in force declares, and a run that did nothing a
   * recording keeps.
   */
  async recordRun(trace: Uint8Array): Promise<Recording> {
    if (this.#options.repository === undefined)
      throw new BrowsingRefusedError("The instance was started without a test repository, which keeps the traces of the recordings: start it with one.");
    const id = this.#options.newId();
    const file = await this.#tracePath(id, true);
    await writeFile(file, trace);
    try {
      const actions = await this.#options.readTrace(file).catch(() => {
        throw new BrowsingRefusedError("The trace of the run cannot be read: run the test again, then start from its new execution.");
      });
      const { application, environment, tabOf } = await this.#tabsOf(actions);
      const steps = tracedSteps(actions, tabOf);
      if (steps.length === 0)
        throw new BrowsingRefusedError("The run did nothing on its page that a recording keeps: record the navigation on a browser instead.");
      const recording: Recording = { id, application, environment, startedAt: steps[0]!.at, stoppedAt: steps.at(-1)!.at, steps };
      await this.#options.recordings.add(recording);
      return recording;
    } catch (refusal) {
      await rm(file, { force: true });
      throw refusal;
    }
  }

  /**
   * Closes a browser, and keeps the recording it was keeping.
   *
   * @throws {@link UnknownBrowserError} when no browser is open under the identifier.
   */
  async close(id: string): Promise<void> {
    const session = this.#session(id);
    if (session.recording !== undefined) await this.stopRecording(id);
    this.#open.delete(id);
    session.tell({ kind: "closed" });
    await session.page.close();
  }

  /** Closes every browser and the browser of the instance, as the process stops: the recordings that run are kept. */
  async closeAll(): Promise<void> {
    // A browser closed leaves the map as it is read, which a map allows.
    for (const id of this.#open.keys()) await this.close(id);
    await this.#options.pages.close();
  }

  /** @returns The recordings kept, the latest started first, without their steps. */
  recordings(): Promise<RecordingSummary[]> {
    return this.#options.recordings.list();
  }

  /**
   * @returns The recording kept under the identifier, with its steps.
   * @throws {@link UnknownRecordingError} when none is kept under it.
   */
  async recording(id: string): Promise<Recording> {
    const recording = await this.#options.recordings.get(id);
    if (recording === undefined) throw new UnknownRecordingError(id);
    return recording;
  }

  /**
   * Marks the value of a step of a recording: a secret a variable gives, or data the tests vary; or takes its mark away.
   *
   * @param id - The identifier of the recording.
   * @param number - The number of the step, from 1.
   * @param mark - The mark; none to take the mark of the step away.
   * @returns The recording, its steps as they are now kept.
   * @throws {@link UnknownRecordingError} when no recording is kept under the identifier.
   * @throws {@link BrowsingRefusedError} saying what to do, for a step the mark does not suit.
   */
  async markStep(id: string, number: number, mark?: StepMark): Promise<Recording> {
    const recording = await this.recording(id);
    const steps = markedSteps(recording.steps, number, mark);
    await this.#options.recordings.replaceSteps(id, steps);
    return { ...recording, steps };
  }

  /**
   * Cuts a step out of a recording: those after it move up a number.
   *
   * @param id - The identifier of the recording.
   * @param number - The number of the step, from 1.
   * @returns The recording, its steps as they are now kept.
   * @throws {@link UnknownRecordingError} when no recording is kept under the identifier.
   * @throws {@link BrowsingRefusedError} saying what to do, for a step the recording does not have, and its only step.
   */
  async cutStep(id: string, number: number): Promise<Recording> {
    const recording = await this.recording(id);
    const steps = cutSteps(recording.steps, number);
    await this.#options.recordings.replaceSteps(id, steps);
    return { ...recording, steps };
  }

  /**
   * @returns The Playwright trace of a recording, as a zip the trace viewer opens.
   * @throws {@link UnknownRecordingError} when no recording is kept under the identifier, or its trace cannot be read.
   */
  async trace(id: string): Promise<Uint8Array> {
    await this.recording(id);
    try {
      return await readFile(await this.#tracePath(id, false));
    } catch {
      throw new UnknownRecordingError(id);
    }
  }

  /** The browser open under an identifier. */
  #session(id: string): BrowsingSession {
    const session = this.#open.get(id);
    if (session === undefined) throw new UnknownBrowserError(id);
    return session;
  }

  /** The address of the user interface of an application in an environment, as the configuration in force declares it. */
  async #uiUrl(applicationId: string, environmentName: string): Promise<string> {
    const revision = await this.#options.configuration.inForce();
    const application = revision?.document.applications.find((candidate) => candidate.id === applicationId);
    if (application === undefined)
      throw new BrowsingRefusedError(`The configuration in force declares no application ${applicationId}: choose one it declares.`);
    const environment = application.environments.find((candidate) => candidate.name === environmentName);
    if (environment === undefined)
      throw new BrowsingRefusedError(
        `${applicationId} has no environment ${environmentName}: choose one of ${application.environments.map((candidate) => candidate.name).join(", ")}.`,
      );
    if (environment.uiUrl === undefined)
      throw new BrowsingRefusedError(
        `${applicationId} has no user interface in ${environmentName}: give the environment the address of its user interface first.`,
      );
    return environment.uiUrl;
  }

  /**
   * The application and the environment whose user interface the first page of a run opened, and the tab of each page
   * of the run: the first is the page of the recording; a page that opened the user interface of another application
   * is the tab of that application; any other is left out.
   */
  async #tabsOf(
    actions: readonly TracedAction[],
  ): Promise<{ application: string; environment: string; tabOf: (page: string, url: string) => TracedTab | undefined }> {
    const revision = await this.#options.configuration.inForce();
    const env = await this.#options.env.current();
    const originOf = (url: string | undefined) => (url === undefined || !URL.canParse(url) ? undefined : new URL(url).origin);
    const shown = (url: string | undefined) => {
      const origin = originOf(url);
      for (const application of revision?.document.applications ?? [])
        for (const { name, uiUrl } of application.environments)
          if (uiUrl !== undefined && origin !== undefined && new URL(uiUrl).origin === origin)
            return { application: application.id, environment: name, uiUrl, credentials: credentialsOf(application.authentication.accounts ?? [], env) };
      return undefined;
    };
    const [first] = actions;
    const main = shown(first?.url);
    if (main === undefined)
      throw new BrowsingRefusedError(
        `No application of the configuration in force shows ${originOf(first?.url) ?? "the page of the run"}: give its environment the address of its user interface, then start again.`,
      );
    const tabOf = (page: string, url: string): TracedTab | undefined => {
      if (page === first!.page) return { uiUrl: main.uiUrl, credentials: main.credentials };
      const other = shown(url);
      return other === undefined || other.application === main.application ? undefined : other;
    };
    return { application: main.application, environment: main.environment, tabOf };
  }

  /** The variable that holds a credential of a test account of an application, and its value, which must be set. */
  async #credential(applicationId: string, accountName: string, field: "username" | "password"): Promise<{ variable: string; value: string }> {
    const revision = await this.#options.configuration.inForce();
    const accounts = revision?.document.applications.find((candidate) => candidate.id === applicationId)?.authentication.accounts ?? [];
    const account = accounts.find((candidate) => candidate.name === accountName);
    if (account === undefined)
      throw new BrowsingRefusedError(
        `${applicationId} has no test account ${accountName}: choose one of ${accounts.map((candidate) => candidate.name).join(", ") || "its accounts, once the configuration declares some"}.`,
      );
    const variable = field === "username" ? account.usernameEnv : account.passwordEnv;
    const value = (await this.#options.env.current())[variable] ?? "";
    if (value === "") throw new BrowsingRefusedError(`The variable ${variable} is not set: give it its value in the settings, then try again.`);
    return { variable, value };
  }

  /** Where the trace of a recording is written, its folder made first when asked. */
  async #tracePath(id: string, make: boolean): Promise<string> {
    const { repository, configuration } = this.#options;
    const stateDir = (await configuration.inForce())?.document.repository?.stateDir ?? DEFAULT_REPOSITORY.stateDir;
    // A recording starts only with a test repository, and a trace is read only of one kept.
    const folder = join(repository!, stateDir, "recordings");
    if (make) await mkdir(folder, { recursive: true });
    return join(folder, `${id}.zip`);
  }

  #at(): string {
    return this.#options.now().toISOString();
  }
}

/** The credentials of test accounts that are set, each with the variable that holds it. */
function credentialsOf(accounts: readonly Account[], env: Readonly<Record<string, string | undefined>>): Map<string, string> {
  const variables = accounts.flatMap(({ usernameEnv, passwordEnv }) => [usernameEnv, passwordEnv]);
  return new Map(variables.flatMap((variable) => (env[variable] ? [[env[variable], variable] as const] : [])));
}
