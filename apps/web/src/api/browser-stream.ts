import type { BrowsingEvent } from "@open-qa-stack/domain/sessions";
import { API_BASE } from "./api-client.ts";
import { LONGEST_RETRY_MS, RETRY_MS, type StreamState } from "./event-stream.ts";

/** What the stream of a browser of the instance tells whoever follows it. */
export interface BrowserStreamListener {
  /** An event arrived: what rrweb recorded of the page, where it moved, a step recorded, or its closing. */
  readonly event: (event: BrowsingEvent) => void;
  /** The stream changed state. */
  readonly state: (state: StreamState) => void;
}

/** The event a frame of the stream carries; none for a frame that is not JSON, or not an event of a browser. */
function eventOf(data: string): BrowsingEvent | undefined {
  try {
    const frame = JSON.parse(data) as Partial<BrowsingEvent> | null;
    return typeof frame?.kind === "string" ? (frame as BrowsingEvent) : undefined;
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
  const address = `${API_BASE}/browsers/${encodeURIComponent(id)}/events`;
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
      const event = eventOf(message.data);
      if (event === undefined) return;
      listener.event(event);
      if (event.kind !== "closed") return;
      stop();
      listener.state("ended");
    };
  };
  connect();
  return stop;
}
