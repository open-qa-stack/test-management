import { useEffect, useRef, useState, type ReactNode } from "react";
import { Replayer } from "@rrweb/replay";
import { followAgentScreen } from "../api/browser-stream.ts";
import type { StreamState } from "../api/event-stream.ts";
import { t } from "../i18n/i18n.ts";
import { AgentPages } from "./agent-pages.ts";

/** The width of a page of the agents when its document whole does not tell it, in pixels: that Playwright opens by default. */
const DEFAULT_WIDTH = 1280;

/** What the screen of the agents tells above the page: the application whose page it plays, whether the run ended, whether the stream is cut. */
interface Told {
  readonly application?: string;
  readonly ended: boolean;
  readonly cut: boolean;
}

/**
 * The pages the agents of a session drive, shown live as they drive them: rrweb rebuilds the page of the application
 * they acted on last, in a frame sandboxed where no script of the page runs and nothing a person does reaches it,
 * scaled to the width it is given.
 *
 * @param props - The identifier of the session.
 * @returns The stage of the page, under what it shows.
 */
export function AgentView({ id }: { readonly id: string }): ReactNode {
  const stage = useRef<HTMLDivElement>(null);
  const [told, setTold] = useState<Told>({ ended: false, cut: false });
  useEffect(() => {
    const root = stage.current!;
    const pages = new AgentPages();
    let replayer: Replayer | undefined;
    let width = DEFAULT_WIDTH;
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
        const step = pages.take(event);
        if (step === undefined) return;
        if (step.kind === "add") return play(step.event);
        replayer?.destroy();
        replayer = new Replayer([], { root, liveMode: true, mouseTail: false, showWarning: false });
        replayer.startLive(Date.now());
        width = step.width ?? DEFAULT_WIDTH;
        step.events.forEach(play);
        fit();
        setTold((before) => ({ ...before, application: step.application }));
      },
      state: (state: StreamState) => setTold((before) => ({ ...before, cut: state === "reconnecting" })),
    });
    return () => {
      stop();
      resized.disconnect();
      replayer?.destroy();
    };
  }, [id]);
  return (
    <div className="agent-view">
      <p className="small muted" role="status">
        {told.ended
          ? t("session.screen.ended")
          : told.application === undefined
            ? t("session.screen.page")
            : t("session.screen.application", { application: told.application })}
      </p>
      {told.cut && (
        <p className="small muted" role="status">
          {t("session.screen.reconnecting")}
        </p>
      )}
      <div ref={stage} className="browser-frame agent-frame" />
    </div>
  );
}
