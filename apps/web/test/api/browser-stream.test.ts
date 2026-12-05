import assert from "node:assert/strict";
import type { BrowsingEvent } from "@open-qa-stack/domain/sessions";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { followAgentScreen, followBrowser } from "../../src/api/browser-stream.ts";
import { LONGEST_RETRY_MS, RETRY_MS, type StreamState } from "../../src/api/event-stream.ts";
import { FakeEventSource } from "./fake-event-source.ts";

const MOVED: BrowsingEvent = { kind: "moved", page: { url: "http://shop/", title: "Shop" } };

/** Follows a browser with a listener that records. */
function follow(id = "b 1"): { readonly told: (BrowsingEvent | StreamState)[]; readonly stop: () => void } {
  const told: (BrowsingEvent | StreamState)[] = [];
  const stop = followBrowser(id, { event: (event) => told.push(event), state: (state) => told.push(state) });
  return { told, stop };
}

/** Sends a frame on the source opened last. */
const frame = (data: string): void => FakeEventSource.last.onmessage?.({ data });

describe("the stream of a browser of the instance", () => {
  beforeEach(() => {
    FakeEventSource.opened.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("window", globalThis);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("tells each event of the browser, leaves out what is none, and ends once the browser closes", () => {
    const { told } = follow();
    assert.equal(FakeEventSource.last.url, "/api/browsers/b%201/events");
    FakeEventSource.last.onopen?.();
    frame(JSON.stringify(MOVED));
    frame("not json");
    frame("null");
    frame('{"type":"other"}');
    frame('{"kind":"closed"}');
    assert.deepEqual(told, ["open", MOVED, { kind: "closed" }, "ended"]);
    assert.equal(FakeEventSource.last.closed, true);
  });

  it("of the pages the agents of a session drive tells each, and ends with the run", () => {
    const told: unknown[] = [];
    followAgentScreen("s 1", { event: (event) => told.push(event), state: (state) => told.push(state) });
    assert.equal(FakeEventSource.last.url, "/api/sessions/s%201/screen");
    const page = { kind: "page", application: "shop", generation: 1, event: { type: 4 } };
    frame(JSON.stringify(page));
    frame('{"kind":"ended"}');
    assert.deepEqual(told, [page, { kind: "ended" }, "ended"]);
  });

  it("connects again after a cut, longer each time nothing came, and stops when asked", () => {
    const { told, stop } = follow();
    for (let cut = 0; cut < 6; cut++) {
      FakeEventSource.last.onerror?.();
      vi.advanceTimersByTime(Math.min(RETRY_MS * 2 ** cut, LONGEST_RETRY_MS));
    }
    assert.equal(FakeEventSource.opened.length, 7);
    FakeEventSource.last.onopen?.();
    FakeEventSource.last.onerror?.();
    stop();
    vi.advanceTimersByTime(LONGEST_RETRY_MS);
    assert.equal(FakeEventSource.opened.length, 7);
    assert.deepEqual(told.slice(-2), ["open", "reconnecting"]);
  });
});
