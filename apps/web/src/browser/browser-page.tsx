import { useState, type ReactNode } from "react";
import type { Recording, StepMark } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { hrefTo, type Route } from "../routing/route.ts";
import { browserHref, replayHref, type ReplayStop } from "./browser-paths.ts";
import { BrowserScreen } from "./browser-screen.tsx";
import { LivePage } from "./live-page.tsx";
import type { BlockControls } from "./block-making.tsx";
import { RecordingScreen } from "./recording-screen.tsx";
import { useBrowsable } from "./use-browsable.ts";

/** The screen of the browsers, in a browser: it keeps them and the recordings in step with the instance, and opens one as the person asks. */
function HomePage({ project }: { readonly project: string }): ReactNode {
  const [opening, setOpening] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  const applications = useBrowsable();
  const browsers = usePolled(() => api.browsers(), "browsers");
  const recordings = usePolled(() => api.recordings(), "recordings");
  const open = (application: string, environment: string): void => {
    setOpening({ pending: true });
    api.openBrowser(application, environment).then(
      (opened) => (window.location.hash = browserHref(opened.id)),
      (error: ApiError) => setOpening({ refusal: error.message }),
    );
  };
  return <BrowserScreen project={project} applications={applications} browsers={browsers} recordings={recordings} controls={{ open, ...opening }} />;
}

/** The screen of a recording, in a browser; when its replay stopped, with the request to the agents about that step. */
function RecordingPage({ project, id, stop }: { readonly project: string; readonly id: string; readonly stop?: ReplayStop }): ReactNode {
  const recording = usePolled(() => api.recording(id), `recording:${id}`);
  const [starting, setStarting] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  // The form is drawn once the recording is told: the session works in its environment.
  const start = (request: string, step?: number): void => {
    setStarting({ pending: true });
    api.open({ request, environment: recording.value!.environment, recording: id, ...(step === undefined ? {} : { step }) }).then(
      (session) => window.location.assign(hrefTo(`/agent/sessions/${session.id}`)),
      (error: ApiError) => setStarting({ refusal: error.message }),
    );
  };
  // A step marked is drawn at once, before the next reading of the recording tells it too.
  const [marked, setMarked] = useState<Recording>();
  const [marking, setMarking] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  const mark = (number: number, stepMark?: StepMark): void => {
    setMarking({ pending: true });
    api.markStep(id, number, stepMark).then(
      (kept) => {
        setMarked(kept);
        setMarking({});
      },
      (error: ApiError) => setMarking({ refusal: error.message }),
    );
  };
  // The button is drawn once the recording is told: the browser opens on its application and environment.
  const [replaying, setReplaying] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  const replay = (): void => {
    const { application, environment } = recording.value!;
    setReplaying({ pending: true });
    api.openBrowser(application, environment).then(
      (opened) => (window.location.hash = replayHref(opened.id, id)),
      (error: ApiError) => setReplaying({ refusal: error.message }),
    );
  };
  const cut = (number: number): void => {
    setMarking({ pending: true });
    api.cutStep(id, number).then(
      (kept) => {
        setMarked(kept);
        setMarking({});
      },
      (error: ApiError) => setMarking({ refusal: error.message }),
    );
  };
  const shown = marked === undefined ? recording : { ...recording, value: marked };
  const [making, setMaking] = useState<Omit<BlockControls, "make">>({});
  const make = (title: string): void => {
    setMaking({ pending: true });
    api.makeBlock(id, title).then(
      (made) => setMaking({ made }),
      (error: ApiError) => setMaking({ refusal: error.message }),
    );
  };
  return (
    <RecordingScreen
      project={project}
      recording={shown}
      controls={{ start, ...starting }}
      marking={{ mark, cut, ...marking }}
      blocks={{ make, ...making }}
      replaying={{ replay, ...replaying }}
      {...(stop === undefined ? {} : { stop })}
    />
  );
}

/**
 * The screens of the browsers of the instance in a browser, as the address names them: their list, one open, or a
 * recording.
 *
 * @param props - The name of the project, and where the console is.
 * @returns The screen of the route.
 */
export function BrowserPage({ project, route }: { readonly project: string; readonly route: Route }): ReactNode {
  const { id, recording, panel, replay, step, stopped } = route.query;
  if (recording !== undefined) {
    const stop = Number(step) > 0 && stopped !== undefined ? { step: Number(step), reason: stopped } : undefined;
    // The form is drawn anew for a request about another step.
    return <RecordingPage key={`${recording}:${stop?.step ?? ""}`} project={project} id={recording} {...(stop === undefined ? {} : { stop })} />;
  }
  if (id !== undefined)
    return <LivePage key={id} project={project} id={id} {...(panel === undefined ? {} : { panel })} {...(replay === undefined ? {} : { replay })} />;
  return <HomePage project={project} />;
}
