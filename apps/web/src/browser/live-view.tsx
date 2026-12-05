import { useEffect, useRef, type ReactNode } from "react";
import { Replayer } from "@rrweb/replay";
import type { BrowsingEvent, Gesture } from "@open-qa-stack/domain/sessions";
import { followBrowser } from "../api/browser-stream.ts";
import type { StreamState } from "../api/event-stream.ts";
import { captureGestures, type ArmedCredential } from "./gesture-capture.ts";

/** The size of the page of a browser of the instance, in pixels, as the instance opens it. */
const VIEWPORT = { width: 1280, height: 800 };

/** What the page shown live is told, and tells. */
export interface LiveViewProps {
  /** The identifier of the browser. */
  readonly id: string;
  /** Told each event of the browser that is not of its page: where it moved, a step recorded, its closing. */
  readonly onEvent: (event: Exclude<BrowsingEvent, { kind: "page" }>) => void;
  /** Told where the stream of the page is. */
  readonly onState: (state: StreamState) => void;
  /** Sends a gesture of the person. */
  readonly send: (gesture: Gesture) => void;
  /** The credential the next click fills, when the person chose one. */
  readonly armed: ArmedCredential | undefined;
  /** Called once the credential is used. */
  readonly disarm: () => void;
  /** Whether the next click designates its element rather than acting on it. */
  readonly designating: boolean;
  /** Designates an element, by its node in the generation shown. */
  readonly designate: (generation: number, node: number) => void;
}

/**
 * The page of a browser of the instance, shown live: rrweb rebuilds its document, as the instance records it, in a frame
 * sandboxed, where no script of the page runs; what the person does there is captured and sent as gestures. The frame
 * keeps the size of the page, scaled to the width it is given.
 *
 * @param props - The browser, and what it tells and is told.
 * @returns The stage of the page.
 */
export function LiveView({ id, onEvent, onState, send, armed, disarm, designating, designate }: LiveViewProps): ReactNode {
  const stage = useRef<HTMLDivElement>(null);
  // The latest callbacks, read by the listeners set once per browser.
  const latest = useRef({ onEvent, onState, send, armed, disarm, designating, designate });
  latest.current = { onEvent, onState, send, armed, disarm, designating, designate };
  useEffect(() => {
    const root = stage.current!;
    const replayer = new Replayer([], { root, liveMode: true, mouseTail: false, triggerFocus: false, showWarning: false });
    replayer.startLive(Date.now());
    replayer.enableInteract();
    let generation = 0;
    let stopCapture = (): void => undefined;
    // The document of the frame is written anew with each document whole: the capture listens to the one shown.
    const capture = (): void => {
      stopCapture();
      stopCapture = captureGestures(replayer.iframe.contentDocument!, {
        generation: () => generation,
        nodeOf: (target) => {
          const node = replayer.getMirror().getId(target as Node);
          return node > 0 ? node : undefined;
        },
        armed: () => latest.current.armed,
        disarm: () => latest.current.disarm(),
        send: (gesture) => latest.current.send(gesture),
        designating: () => latest.current.designating,
        designate: (generation, node) => latest.current.designate(generation, node),
      });
    };
    replayer.on("fullsnapshot-rebuilded", capture);
    const fit = (): void => {
      replayer.wrapper.style.transform = `scale(${root.clientWidth / VIEWPORT.width})`;
    };
    const resized = new ResizeObserver(fit);
    resized.observe(root);
    const stop = followBrowser(id, {
      event: (event) => {
        if (event.kind !== "page") {
          latest.current.onEvent(event);
          return;
        }
        generation = event.generation;
        // The page is played as it comes: each event is dated as it arrives.
        replayer.addEvent({ ...(event.event as object), timestamp: Date.now() } as never);
      },
      state: (state) => latest.current.onState(state),
    });
    return () => {
      stop();
      resized.disconnect();
      stopCapture();
      replayer.destroy();
    };
  }, [id]);
  return <div ref={stage} className={designating ? "browser-frame designating" : "browser-frame"} />;
}
