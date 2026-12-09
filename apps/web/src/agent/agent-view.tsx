import { useEffect, useRef, useState, type ReactNode } from "react";
import { Replayer } from "@rrweb/replay";
import { followAgentScreen } from "../api/browser-stream.ts";
import { captureGestures, designatingOnly, mirroredNode } from "../browser/gesture-capture.ts";
import type { StreamState } from "../api/event-stream.ts";
import { t } from "../i18n/i18n.ts";
import { AgentPages } from "./agent-pages.ts";

/** The width of a page of the agents when its document whole does not tell it, in pixels: that Playwright opens by default. */
const DEFAULT_WIDTH = 1280;

/**
 * What the screen of the agents tells above the page: the application whose page it plays, whether the run ended,
 * whether another process runs it, whether the stream is cut.
 */
interface Told {
  readonly application?: string;
  readonly ended: boolean;
  readonly elsewhere: boolean;
  readonly cut: boolean;
  /** How many documents whole it played, each in a player of its own. */
  readonly shown: number;
}

/** What the screen of the agents is told. */
export interface AgentViewProps {
  /** The identifier of the session. */
  readonly id: string;
  /** Designates an element of the page shown, by its application and its node in the generation shown; none while the person designates nothing. */
  readonly designate?: (application: string, generation: number, node: number) => void;
}

/**
 * The pages the agents of a session drive, shown live as they drive them: rrweb rebuilds the page of the application
 * they acted on last, in a frame sandboxed where no script of the page runs and nothing a person does reaches it,
 * scaled to the width it is given.
 *
 * While a person designates, a click on the page designates its element, by the node rrweb gave it in the document
 * shown, and acts on nothing.
 *
 * @param props - The identifier of the session, and what designates an element, while the person designates one.
 * @returns The stage of the page, under what it shows.
 */
export function AgentView({ id, designate }: AgentViewProps): ReactNode {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef<Replayer | undefined>(undefined);
  // The latest designation, read by the capture set once per document.
  const latest = useRef(designate);
  latest.current = designate;
  const [told, setTold] = useState<Told>({ ended: false, elsewhere: false, cut: false, shown: 0 });
  const designating = designate !== undefined;
  // The page shown lets clicks reach it only while the person designates, a page played anew included.
  useEffect(() => {
    if (shown.current === undefined) return;
    if (designating) shown.current.enableInteract();
    else shown.current.disableInteract();
  }, [designating, told.shown]);
  useEffect(() => {
    const root = stage.current!;
    const pages = new AgentPages();
    let replayer: Replayer | undefined;
    let width = DEFAULT_WIDTH;
    let application = "";
    let generation = 0;
    let stopCapture = (): void => undefined;
    const fit = (): void => {
      if (replayer !== undefined) replayer.wrapper.style.transform = `scale(${root.clientWidth / width})`;
    };
    const resized = new ResizeObserver(fit);
    resized.observe(root);
    // The page is played as it comes: each event is dated as it arrives.
    const play = (event: unknown): void => replayer!.addEvent({ ...(event as object), timestamp: Date.now() } as never);
    const stop = followAgentScreen(id, {
      event: (event) => {
        if (event.kind === "ended") return setTold((before) => ({ ...before, ended: true }));
        if (event.kind === "elsewhere") return setTold((before) => ({ ...before, elsewhere: true }));
        const step = pages.take(event);
        if (step === undefined) return;
        // The events played are of the page shown: the document they belong to is the one a click designates in.
        generation = event.generation;
        if (step.kind === "add") return play(step.event);
        replayer?.destroy();
        application = step.application;
        const playing = new Replayer([], { root, liveMode: true, mouseTail: false, triggerFocus: false, showWarning: false });
        replayer = playing;
        shown.current = playing;
        // Each document whole is written anew in the frame: the capture listens to the one shown, and designates only.
        playing.on("fullsnapshot-rebuilded", () => {
          stopCapture();
          stopCapture = captureGestures(
            playing.iframe.contentDocument!,
            designatingOnly({
              generation: () => generation,
              nodeOf: (target) => mirroredNode(playing.getMirror(), target),
              designate: (seen, node) => latest.current?.(application, seen, node),
            }),
          );
        });
        playing.startLive(Date.now());
        width = step.width ?? DEFAULT_WIDTH;
        step.events.forEach(play);
        fit();
        setTold((before) => ({ ...before, application: step.application, shown: before.shown + 1 }));
      },
      state: (state: StreamState) => setTold((before) => ({ ...before, cut: state === "reconnecting" })),
    });
    return () => {
      stop();
      resized.disconnect();
      stopCapture();
      replayer?.destroy();
    };
  }, [id]);
  return (
    <div className="agent-view">
      <p className="small muted" role="status">
        {told.ended
          ? t("session.screen.ended")
          : told.elsewhere
            ? t("session.screen.elsewhere")
            : told.application === undefined
              ? t("session.screen.page")
              : t("session.screen.application", { application: told.application })}
      </p>
      {told.cut && (
        <p className="small muted" role="status">
          {t("session.screen.reconnecting")}
        </p>
      )}
      <div ref={stage} className={designating ? "browser-frame agent-frame designating" : "browser-frame agent-frame"} />
    </div>
  );
}
