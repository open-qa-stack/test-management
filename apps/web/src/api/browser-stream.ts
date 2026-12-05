import type { AgentScreenEvent, BrowsingEvent } from "@open-qa-stack/domain/sessions";
import { API_BASE } from "./api-client.ts";
import { LONGEST_RETRY_MS, RETRY_MS, type StreamState } from "./event-stream.ts";

/** What a stream of pages tells whoever follows it. */
export interface LiveStreamListener<Event> {
  /** An event arrived. */
  readonly event: (event: Event) => void;
  /** The stream changed state. */
  readonly state: (state: StreamState) => void;
}

/** What the stream of a browser of the instance tells: what rrweb recorded of the page, where it moved, a step recorded, or its closing. */
export type BrowserStreamListener = LiveStreamListener<BrowsingEvent>;

/** The event a frame of the stream carries; none for a frame that is not JSON, or not an event of a kind. */
function eventOf<Event extends { readonly kind: string }>(data: string): Event | undefined {
  try {
    const frame = JSON.parse(data) as Partial<Event> | null;
    return typeof frame?.kind === "string" ? (frame as Event) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Follows what a browser of the instance shows until it closes.
 *
 * @remarks
 * The stream connects again by itself after a cut, waiting longer each time nothing came: the instance records the page
 * whole again for each new connection, so that nothing is lost but the changes made meanwhile, which that page holds.
 * The event that says the browser closed ends the stream.
 *
 * @param id - The identifier of the browser.
 * @param listener - What to tell.
 * @returns What stops following the browser.
 */
export function followBrowser(id: string, listener: BrowserStreamListener): () => void {
  return followLive(`${API_BASE}/browsers/${encodeURIComponent(id)}/events`, "closed", listener);
}

/**
 * Follows the pages the agents of a session drive until its run ends.
 *
 * @param id - The identifier of the session.
 * @param listener - What to tell: what rrweb recorded of the page of each application, then the end of the run.
 * @returns What stops following the pages.
 */
export function followAgentScreen(id: string, listener: LiveStreamListener<AgentScreenEvent>): () => void {
  return followLive(`${API_BASE}/sessions/${encodeURIComponent(id)}/screen`, "ended", listener);
}

/**
 * Follows a stream of pages until the event that ends it.
 *
 * @remarks
 * The stream connects again by itself after a cut, waiting longer each time nothing came: the instance records the pages
 * whole again for each new connection, so that nothing is lost but the changes made meanwhile, which those pages hold.
 *
 * @param address - The address of the stream.
 * @param last - The kind of the event that ends it.
 * @param listener - What to tell.
 * @returns What stops following.
 */
function followLive<Event extends { readonly kind: string }>(address: string, last: Event["kind"], listener: LiveStreamListener<Event>): () => void {
  let source: EventSource;
  let cuts = 0;
  let retry: number | undefined;
  const stop = (): void => {
    source.close();
    window.clearTimeout(retry);
  };
  const connect = (): void => {
    source = new EventSource(address);
    source.onopen = () => {
      cuts = 0;
      listener.state("open");
    };
    source.onerror = () => {
      source.close();
      listener.state("reconnecting");
      retry = window.setTimeout(connect, Math.min(RETRY_MS * 2 ** cuts, LONGEST_RETRY_MS));
      cuts += 1;
    };
    source.onmessage = (message: MessageEvent<string>) => {
      const event = eventOf<Event>(message.data);
      if (event === undefined) return;
      listener.event(event);
      if (event.kind !== last) return;
      stop();
      listener.state("ended");
    };
  };
  connect();
  return stop;
}
