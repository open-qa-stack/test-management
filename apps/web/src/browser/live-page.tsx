import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { BrowsingEvent, Designation, Gesture, RecordedStep, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import type { StreamState } from "../api/event-stream.ts";
import { api } from "../api/instance-api.ts";
import { browserHref, forbiddenHref, recordingHref } from "./browser-paths.ts";
import { ForbiddenPanel } from "./forbidden-panel.tsx";
import type { ArmedCredential } from "./gesture-capture.ts";
import { LiveScreen } from "./live-screen.tsx";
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

/**
 * The screen of a browser of the instance open, in a browser: it shows its page live, sends what the person does on it,
 * one gesture after the other, and follows the recording under way, whose steps come with the events of the browser.
 *
 * The person may designate an element of the page, then forbid it the agents in the panel of the address `?panel=forbidden`.
 *
 * @param props - The name of the project, the identifier of the browser, and the panel open.
 * @returns The screen.
 */
export function LivePage({ project, id, panel }: { readonly project: string; readonly id: string; readonly panel?: string }): ReactNode {
  const [browser, setBrowser] = useState<SharedBrowser>();
  const [gone, setGone] = useState(false);
  const [state, setState] = useState<StreamState>("connecting");
  const [steps, setSteps] = useState<readonly RecordedStep[]>([]);
  const [armed, setArmed] = useState<ArmedCredential>();
  const [pending, setPending] = useState(0);
  const [refusal, setRefusal] = useState<string>();
  const [designating, setDesignating] = useState(false);
  const [designation, setDesignation] = useState<Designation>();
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
      setDesignating(false);
      ask(api.designate(id, generation, node), (designated) => {
        setDesignation(designated);
        window.location.hash = forbiddenHref(id);
      });
    },
    [ask, id],
  );
  const accounts = applications.value?.find(({ id: application }) => application === browser?.application)?.accounts ?? [];
  return (
    <LiveScreen
      project={project}
      {...(browser === undefined ? {} : { browser })}
      gone={gone}
      state={state}
      steps={steps}
      accounts={accounts}
      {...(armed === undefined ? {} : { armed })}
      pending={pending > 0}
      {...(refusal === undefined ? {} : { refusal })}
      designating={designating}
      {...(forbidden.areas === undefined ? {} : { forbidden: forbidden.areas.length })}
      {...(browser === undefined
        ? {}
        : { panel: panel === "forbidden" ? <Forbidding id={id} browser={browser} designation={designation} forbidden={forbidden} /> : undefined })}
      stage={
        browser === undefined ? null : (
          <LiveView
            id={id}
            onEvent={told}
            onState={setState}
            send={send}
            armed={armed}
            disarm={() => setArmed(undefined)}
            designating={designating}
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
        close: () => ask(api.closeBrowser(id), () => (window.location.hash = browserHref())),
      }}
    />
  );
}
