import { join } from "node:path";
import { declaredValues, readsImages, type Application, type ReachableKnowledge, type ResolvedConfig, type ToolDefinition } from "@open-qa-stack/domain";
import { apiTools, browserTools, knowledgeTools, scopedToolName, type BrowserAccess } from "@open-qa-stack/tools";
import { configSecrets } from "../common/config-secrets.ts";
import type { MadeRecords } from "./made-records.ts";
import type { RecordLedger } from "./record-ledger.ts";
import { ScreenWatch } from "./screen-watch.ts";
import { SourceWatch } from "./source-watch.ts";

/** What a session of a design works on. */
export interface SessionScope {
  /** The resolved configuration. */
  readonly config: ResolvedConfig;
  /** Absolute path of the test repository. */
  readonly repositoryRoot: string;
  /** Environment holding the connection strings and credentials the configuration names. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Name of the environment the session works on. */
  readonly environment: string;
  /** The applications the session has the browser tools of, when they have a user interface in the environment. */
  readonly applications: readonly Application[];
  /** The knowledge sources the session has the tools of. */
  readonly sources: readonly ReachableKnowledge[];
  /** The databases the run reads without free queries, by their identifiers: the session has their other tools alone. */
  readonly withoutFreeQuery: readonly string[];
  /** When the task started: the tools of the logs read from there. */
  readonly start: Date;
  /** How the browser starts and waits; a headless Chromium with the default waits when `undefined`. */
  readonly browser: Pick<BrowserAccess, "launch" | "actionTimeoutMs" | "navigationTimeoutMs" | "settleTimeoutMs" | "watch"> | undefined;
  /** Whether the session tests the APIs of its applications: it calls them, and opens no browser. `false` by default. */
  readonly api?: boolean;
  /** The records the sessions of the run created so far, which this one adds to; those of this session alone when `undefined`. */
  readonly made?: MadeRecords;
  /** The records the agents called an API on, which the sessions of the run share; those of this session alone when `undefined`. */
  readonly ledger?: RecordLedger;
}

/** The tools of one session of a design, watched, and how to release the browser behind them. */
export interface SessionTools {
  /** What the session sees of the screens; it gives the browser tools. */
  readonly screens: ScreenWatch;
  /** What the session reads of the knowledge sources; it gives their tools. */
  readonly reads: SourceWatch;
  /** Closes the browser; to call once the session is over. */
  close(): Promise<void>;
}

/**
 * Builds the tools of one session of a design: the browser tools of its applications and the tool that calls the first API
 * of each — or, for a session of the API, the tool that calls each of its APIs alone —, and the tools of its knowledge sources, each behind a watch of its own, so that what a session saw and read is its alone.
 *
 * @remarks
 * The browser starts at the first call of a browser tool. The watch of the screens checks on the page, with
 * the browser of the session and without the model, the locators it builds itself. The search of each base says that the data of a
 * plan come from results such as its own; the tools of a source attached only to applications the session does not test
 * warn of it with each answer. A base the run reads without free queries has no tool that runs one: neither the tools nor
 * what the session is told of them, which comes from them, name it.
 *
 * @param scope - What the session works on.
 * @returns The watches, which give the tools, and the means to close the browser.
 */
export function sessionTools(scope: SessionScope): SessionTools {
  const { config, repositoryRoot, env, applications, sources, withoutFreeQuery } = scope;
  const browser = browserTools(applications, {
    environment: scope.environment,
    env,
    screenshotsDir: join(repositoryRoot, config.repository.stateDir, "screenshots"),
    vision: readsImages(config.model),
    secrets: configSecrets(config, env),
    ...scope.browser,
  });
  const secrets = declaredValues(config, env);
  // A session of the API calls it with a tool of its own, whose calls the watch numbers as it numbers those of the browser.
  // A session of the screens has it too, to prepare the data of a test or put them back, on the first API of each
  // application alone: the one a test of the screens is given the address of.
  const watching: { screens?: ScreenWatch } = {};
  const callable = scope.api === true ? applications : applications.map(firstApiOnly);
  const calls = apiTools(callable, {
    environment: scope.environment,
    env,
    secrets,
    number: () => watching.screens!.nextNumber(),
    whole: (action, body) => watching.screens!.keep(action, body),
  });
  const screens = new ScreenWatch(
    applications.map((application) => application.id),
    scope.api === true ? calls : [...browser.tools, ...calls],
    (application, targets) => browser.matches(application, targets),
    scope.made,
    scope.ledger,
  );
  watching.screens = screens;
  // A source attached only to applications the session does not test warns of it with each answer.
  const tested = applications.map((application) => application.id);
  const tools = knowledgeTools(sources, { repositoryRoot, env, secrets, taskStart: scope.start, applications: tested, withoutFreeQuery });
  return { screens, reads: new SourceWatch(sources, withDataHint(tools, sources), secrets), close: () => browser.close() };
}

/** An application, each of its environments with its first API alone. */
function firstApiOnly(application: Application): Application {
  return {
    ...application,
    environments: application.environments.map((environment) =>
      environment.apis === undefined ? environment : { ...environment, apis: environment.apis.slice(0, 1) },
    ),
  };
}

/** The tools of the sources, the search of each base saying that the data of a plan come from results such as its own. */
function withDataHint(tools: readonly ToolDefinition[], sources: readonly ReachableKnowledge[]): ToolDefinition[] {
  const searches = new Set(sources.filter((source) => source.type === "postgresql").map((source) => scopedToolName(source.id, "search")));
  return tools.map((tool) =>
    searches.has(tool.name) ? { ...tool, description: `${tool.description} A value of the data of a plan comes from a result such as this one.` } : tool,
  );
}
