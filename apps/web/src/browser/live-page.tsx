import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { BrowsingEvent, DesignatedNode, Designation, Gesture, RecordedStep, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import type { StreamState } from "../api/event-stream.ts";
import { api } from "../api/instance-api.ts";
import { hrefTo } from "../routing/route.ts";
import { AskPanel } from "./ask-panel.tsx";
import { askHref, browserHref, forbiddenHref, recordingHref } from "./browser-paths.ts";
import { Opening } from "./browser-screen.tsx";
import { ForbiddenPanel } from "./forbidden-panel.tsx";
import type { ArmedCredential } from "./gesture-capture.ts";
import { LiveScreen, type Designating, type ReplayState } from "./live-screen.tsx";
import { LiveView } from "./live-view.tsx";
import { useBrowsable } from "./use-browsable.ts";
import { useForbidden, type Forbidden } from "./use-forbidden.ts";

/** The panel of what the agents are forbidden in the application of a browser, with the element the person designated last. */
function Forbidding({
  id,
  browser,
  designation,
  forbidden,
}: {
  readonly id: string;
  readonly browser: SharedBrowser;
  readonly designation: Designation | undefined;
  readonly forbidden: Forbidden;
}): ReactNode {
  const where = designation?.page ?? browser.page;
  return (
    <ForbiddenPanel
      close={browserHref(id)}
      environment={browser.environment}
      path={new URL(where.url).pathname}
      areas={forbidden.areas}
      designation={designation}
      pending={forbidden.pending}
      refusal={forbidden.refusal}
      controls={forbidden.controls}
    />
  );
}

/** What a person asks the agents of: the element they designated, by its node and as a test finds it; the page whole otherwise. */
interface Asked {
  readonly element: DesignatedNode;
  readonly designation: Designation;
}

/** The panel that asks the agents something of the page of a browser, or of the element the person designated on it. */
function Asking({ id, browser, asked }: { readonly id: string; readonly browser: SharedBrowser; readonly asked: Asked | undefined }): ReactNode {
  const [starting, setStarting] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  const start = (request: string): void => {
    setStarting({ pending: true });
    api.open({ request, browser: { id, ...(asked === undefined ? {} : { element: asked.element }) } }).then(
      (session) => window.location.assign(hrefTo(`/agent/sessions/${session.id}`)),
      (error: ApiError) => setStarting({ refusal: error.message }),
    );
  };
  return (
    <AskPanel
      close={browserHref(id)}
      page={asked?.designation.page ?? browser.page}
      designation={asked?.designation}
      pending={starting.pending === true}
      refusal={starting.refusal}
      controls={{ start }}
    />
  );
}

/**
 * The screen of a browser of the instance open, in a browser: it shows its page live, sends what the person does on it,
 * one gesture after the other, and follows the recording under way, whose steps come with the events of the browser.
 *
 * The person may designate an element of the page, then forbid it the agents in the panel of the address `?panel=forbidden`,
 * or ask them something of it, or of the page whole, in the panel `?panel=ask`. A browser opened to replay a recording,
 * `?replay=<id>`, replays it once it is told, and the address forgets it, so that loading it again replays nothing.
 *
 * @param props - The name of the project, the identifier of the browser, the panel open, and the recording to replay.
 * @returns The screen.
 */
export function LivePage({
  project,
  id,
  panel,
  replay,
}: {
  readonly project: string;
  readonly id: string;
  readonly panel?: string;
  readonly replay?: string;
}): ReactNode {
  const [browser, setBrowser] = useState<SharedBrowser>();
  const [gone, setGone] = useState(false);
  const [state, setState] = useState<StreamState>("connecting");
  const [steps, setSteps] = useState<readonly RecordedStep[]>([]);
  const [armed, setArmed] = useState<ArmedCredential>();
  const [pending, setPending] = useState(0);
  const [refusal, setRefusal] = useState<string>();
  const [designating, setDesignating] = useState<Designating>();
  const [designation, setDesignation] = useState<Designation>();
  const [asked, setAsked] = useState<Asked>();
  const applications = useBrowsable();
  const forbidden = useForbidden(browser?.application);
  useEffect(() => {
    api.browsers().then(
      (open) => {
        const found = open.find((candidate) => candidate.id === id);
        if (found === undefined) setGone(true);
        else setBrowser(found);
      },
      (error: ApiError) => setRefusal(error.message),
    );
  }, [id]);
  /** Asks the instance something of the browser, and tells whether it is under way, and why it was refused. */
  const ask = useCallback(<T,>(asked: Promise<T>, done: (value: T) => void): void => {
    setPending((count) => count + 1);
    asked
      .then(
        (value) => {
          setRefusal(undefined);
          done(value);
        },
        (error: ApiError) => setRefusal(error.message),
      )
      .finally(() => setPending((count) => count - 1));
  }, []);
  const toReplay = useRef(replay);
  const [replayed, setReplayed] = useState<ReplayState>();
  useEffect(() => {
    const recording = toReplay.current;
    if (browser === undefined || recording === undefined) return;
    toReplay.current = undefined;
    window.history.replaceState(null, "", browserHref(id));
    setReplayed({ pending: true });
    api.replay(id, recording).then(
      (done) => {
        setReplayed({ ...done, recording });
        setBrowser(done.browser);
      },
      (error: ApiError) => {
        setReplayed(undefined);
        setRefusal(error.message);
      },
    );
  }, [browser, id]);
  const send = useCallback((gesture: Gesture) => ask(api.act(id, gesture), setBrowser), [ask, id]);
  const told = useCallback((event: Exclude<BrowsingEvent, { kind: "page" }>) => {
    // The page that tells where it moved is shown only with its browser.
    if (event.kind === "moved") setBrowser((shown) => ({ ...shown!, page: event.page }));
    // A step replaces the one of its number: texts typed into one field make one step, which grows.
    else if (event.kind === "step") setSteps((shown) => [...shown.filter(({ number }) => number < event.step.number), event.step]);
    else {
      setBrowser(undefined);
      setGone(true);
    }
  }, []);
  const designate = useCallback(
    (generation: number, node: number) => {
      setDesignating(undefined);
      if (designating === "expect") {
        send({ kind: "expect", generation, node });
        return;
      }
      ask(api.designate(id, generation, node), (designated) => {
        if (designating === "ask") {
          setAsked({ element: { generation, node }, designation: designated });
          window.location.hash = askHref(id);
        } else {
          setDesignation(designated);
          window.location.hash = forbiddenHref(id);
        }
      });
    },
    [ask, designating, id, send],
  );
  // Another application opens in place of the one shown: its browser closes first.
  const change = (application: string, environment: string): void =>
    ask(
      api.closeBrowser(id).then(() => api.openBrowser(application, environment)),
      (opened) => (window.location.hash = browserHref(opened.id)),
    );
  const shown = applications.value?.find(({ id: application }) => application === browser?.application);
  return (
    <LiveScreen
      project={project}
      {...(browser === undefined ? {} : { browser })}
      gone={gone}
      state={state}
      steps={steps}
      {...(shown === undefined ? {} : { name: shown.name })}
      accounts={shown?.accounts ?? []}
      {...(armed === undefined ? {} : { armed })}
      pending={pending > 0}
      {...(refusal === undefined ? {} : { refusal })}
      {...(designating === undefined ? {} : { designating })}
      {...(forbidden.areas === undefined ? {} : { forbidden: forbidden.areas.length })}
      {...(replayed === undefined ? {} : { replay: replayed })}
      {...(browser === undefined
        ? {}
        : {
            panel:
              panel === "forbidden" ? (
                <Forbidding id={id} browser={browser} designation={designation} forbidden={forbidden} />
              ) : panel === "ask" ? (
                <Asking id={id} browser={browser} asked={asked} />
              ) : undefined,
          })}
      {...(browser === undefined || applications.value === undefined
        ? {}
        : { side: <Opening applications={applications.value} controls={{ open: change, pending: pending > 0 }} shown={browser} /> })}
      stage={
        browser === undefined ? null : (
          <LiveView
            id={id}
            onEvent={told}
            onState={setState}
            send={send}
            armed={armed}
            disarm={() => setArmed(undefined)}
            designating={designating !== undefined}
            designate={designate}
          />
        )
      }
      controls={{
        goto: (url) => send({ kind: "goto", url }),
        history: (move) => send({ kind: move }),
        record: () =>
          ask(api.startRecording(id), (started) => {
            setSteps([]);
            setBrowser(started);
          }),
        stop: () => ask(api.stopRecording(id), (kept) => (window.location.hash = recordingHref(kept.id))),
        arm: setArmed,
        designate: setDesignating,
        askPage: () => {
          setDesignating(undefined);
          setAsked(undefined);
          window.location.hash = askHref(id);
        },
        close: () => ask(api.closeBrowser(id), () => (window.location.hash = browserHref())),
        fullScreen: () => void document.querySelector(".oq-browser")!.requestFullscreen(),
      }}
    />
  );
}
