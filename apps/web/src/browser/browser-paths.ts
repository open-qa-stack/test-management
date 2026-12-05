import type { OqasConfig } from "@open-qa-stack/domain/sessions";
import { API_BASE } from "../api/api-client.ts";
import { TRACE_VIEWER } from "../executions/executions-paths.ts";
import { hrefTo } from "../routing/route.ts";

/** The path of the screen of the browsers of the instance. */
export const BROWSER_PATH = "/browser";

/** An application a browser opens on: its environments that have a user interface, and its test accounts. */
export interface BrowsableApplication {
  readonly id: string;
  readonly name: string;
  readonly environments: readonly string[];
  readonly accounts: readonly string[];
}

/**
 * The link to the screen of the browsers, or to one of them.
 *
 * @param id - The identifier of the browser shown; the list of them when left out.
 * @returns The fragment to put in an `href`.
 */
export function browserHref(id?: string): string {
  return hrefTo(BROWSER_PATH, id === undefined ? {} : { id });
}

/**
 * The link to the panel of what the agents are forbidden in the application of a browser open.
 *
 * @param id - The identifier of the browser.
 * @returns The fragment of the address.
 */
export function forbiddenHref(id: string): string {
  return hrefTo(BROWSER_PATH, { id, panel: "forbidden" });
}

/**
 * The link to a browser, with the panel that asks the agents something of its page open.
 *
 * @param id - The identifier of the browser.
 * @returns The fragment of the address.
 */
export function askHref(id: string): string {
  return hrefTo(BROWSER_PATH, { id, panel: "ask" });
}

/**
 * The link to a browser that replays a recording, once it is open.
 *
 * @param id - The identifier of the browser.
 * @param recording - The identifier of the recording.
 * @returns The fragment of the address.
 */
export function replayHref(id: string, recording: string): string {
  return hrefTo(BROWSER_PATH, { id, replay: recording });
}

/** Where the replay of a recording stopped: its step, and why. */
export interface ReplayStop {
  readonly step: number;
  readonly reason: string;
}

/**
 * The link to a recording, with its steps; when its replay stopped, with the request to the agents about that step.
 *
 * @param id - The identifier of the recording.
 * @param stop - Where its replay stopped, when it did.
 * @returns The fragment to put in an `href`.
 */
export function recordingHref(id: string, stop?: ReplayStop): string {
  return hrefTo(BROWSER_PATH, stop === undefined ? { recording: id } : { recording: id, step: String(stop.step), stopped: stop.reason });
}

/**
 * The address of the trace viewer of Playwright opened on the trace of a recording, as the instance serves both.
 *
 * @param id - The identifier of the recording.
 * @returns The address, on the origin of the console.
 */
export function recordingTraceSrc(id: string): string {
  const trace = `${API_BASE}/recordings/${encodeURIComponent(id)}/trace`;
  return `${TRACE_VIEWER}?${new URLSearchParams({ trace }).toString()}`;
}

/**
 * The applications a browser can open on, as the configuration in force declares them.
 *
 * @param document - The configuration in force; none before one was recorded.
 * @returns Each application with an environment that has a user interface, in the order of the configuration.
 */
export function browsableApplications(document: OqasConfig | undefined): BrowsableApplication[] {
  return (document?.applications ?? []).flatMap(({ id, name, environments, authentication }) => {
    const shown = environments.filter(({ uiUrl }) => uiUrl !== undefined).map(({ name: environment }) => environment);
    return shown.length === 0 ? [] : [{ id, name, environments: shown, accounts: (authentication.accounts ?? []).map(({ name: account }) => account) }];
  });
}
