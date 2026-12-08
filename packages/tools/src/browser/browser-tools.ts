import { chromium, type Browser } from "playwright-core";
import type { Application, Environment, ToolDefinition } from "@open-qa-stack/domain";
import type { TargetMatch } from "./application-page.ts";
import { applicationMatches, applicationTools } from "./application-tools.ts";
import { BrowserSession } from "./browser-session.ts";
import type { PageWatcher } from "./page-recorder.ts";
import type { Target } from "./target.ts";

/** Default wait for an element to be ready for an action, in milliseconds. */
export const ACTION_TIMEOUT_MS = 5000;
/** Default wait for an element to act on to be on the page at all, in milliseconds: an action on a target that matches nothing fails once it is over. */
export const MISSING_TIMEOUT_MS = 1000;
/** Default wait for a navigation to load, in milliseconds. */
export const NAVIGATION_TIMEOUT_MS = 15_000;
/** Longest wait for the requests of a page to end once it is opened or acted on, in milliseconds. */
export const SETTLE_TIMEOUT_MS = 3000;

/** What the browser tools of a session need. */
export interface BrowserAccess {
  /** Name of the environment the session works on. */
  readonly environment: string;
  /** Environment holding the credentials of the test accounts. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Folder the screenshots are written to. */
  readonly screenshotsDir: string;
  /** Wait for an element to be ready for an action; `ACTION_TIMEOUT_MS` by default. */
  readonly actionTimeoutMs?: number;
  /** Wait for an element to act on to be on the page at all, the wait for it to be ready at most; `MISSING_TIMEOUT_MS` by default. */
  readonly missingTimeoutMs?: number;
  /** Wait for a navigation to load; `NAVIGATION_TIMEOUT_MS` by default. */
  readonly navigationTimeoutMs?: number;
  /** Wait for the requests of a page to end once it is opened or acted on; `SETTLE_TIMEOUT_MS` by default. */
  readonly settleTimeoutMs?: number;
  /** Starts the browser; a headless Chromium by default. */
  readonly launch?: () => Promise<Browser>;
  /** Whether the model reads images: the screenshot tools then give it the image too; `false` by default. */
  readonly vision?: boolean;
  /**
   * The secrets besides the passwords of the test accounts that no image the model is shown may show, such as
   * the connection strings of the databases and the key of the model; none by default.
   */
  readonly secrets?: readonly string[];
  /** Who watches the pages as the agent drives them, told what rrweb records of them; none by default. */
  readonly watch?: PageWatcher;
}

/** The browser tools of a session, and how to release the browser behind them. */
export interface BrowserToolset {
  /** The tools of every application that has a user interface in the environment. */
  readonly tools: readonly ToolDefinition[];
  /**
   * Counts, on the page of an application as it is now, the elements each target designates, without the
   * model: what a harness checks the locator of an element against.
   *
   * @param application - Identifier of the application.
   * @param targets - The elements, designated as for an action.
   * @returns What each designates, in their order; nothing for an application without a user interface in the environment.
   * @throws Error when the page cannot be opened or read.
   */
  matches(application: string, targets: readonly Target[]): Promise<TargetMatch[]>;
  /** Closes the browser; to call once the session is over. */
  close(): Promise<void>;
}

/**
 * Gives a session the browser tools of each application that has a user interface in its environment.
 *
 * @remarks
 * Each application gets its own browser context, opened on its user interface at the first call of one
 * of its tools. The browser starts at that first call too, and is shared by the applications.
 *
 * @param applications - The applications of the configuration.
 * @param access - The environment, the credentials and the browser.
 * @returns The tools, application after application, and the means to close the browser.
 */
export function browserTools(applications: readonly Application[], access: BrowserAccess): BrowserToolset {
  const actionMs = access.actionTimeoutMs ?? ACTION_TIMEOUT_MS;
  const session = new BrowserSession(
    access.launch ?? (() => chromium.launch()),
    {
      actionMs,
      missingMs: Math.min(access.missingTimeoutMs ?? MISSING_TIMEOUT_MS, actionMs),
      navigationMs: access.navigationTimeoutMs ?? NAVIGATION_TIMEOUT_MS,
      settleMs: access.settleTimeoutMs ?? SETTLE_TIMEOUT_MS,
    },
    access.watch,
  );
  const imageSecrets = (access.secrets ?? []).filter((secret) => secret !== "");
  const tools = applications.flatMap((application) => {
    const environment = application.environments.find((e) => e.name === access.environment);
    return hasUserInterface(environment)
      ? applicationTools(application, environment, {
          session,
          env: access.env,
          screenshotsDir: access.screenshotsDir,
          vision: access.vision ?? false,
          imageSecrets,
        })
      : [];
  });
  const matches = async (id: string, targets: readonly Target[]) => {
    const application = applications.find((candidate) => candidate.id === id);
    const environment = application?.environments.find((e) => e.name === access.environment);
    return hasUserInterface(environment) ? applicationMatches(application!, environment, session, targets) : [];
  };
  return { tools, matches, close: () => session.close() };
}

function hasUserInterface(environment: Environment | undefined): environment is Environment & { uiUrl: string } {
  return environment?.uiUrl !== undefined;
}
