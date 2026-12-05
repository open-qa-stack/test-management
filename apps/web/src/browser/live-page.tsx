import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { BrowsingEvent, Gesture, RecordedStep, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import type { StreamState } from "../api/event-stream.ts";
import { api } from "../api/instance-api.ts";
import { browserHref, recordingHref } from "./browser-paths.ts";
import type { ArmedCredential } from "./gesture-capture.ts";
import { LiveScreen } from "./live-screen.tsx";
import { LiveView } from "./live-view.tsx";
import { useBrowsable } from "./use-browsable.ts";

/**
 * The screen of a browser of the instance open, in a browser: it shows its page live, sends what the person does on it,
 * one gesture after the other, and follows the recording under way, whose steps come with the events of the browser.
 *
 * @param props - The name of the project, and the identifier of the browser.
 * @returns The screen.
 */
export function LivePage({ project, id }: { readonly project: string; readonly id: string }): ReactNode {
  const [browser, setBrowser] = useState<SharedBrowser>();
  const [gone, setGone] = useState(false);
  const [state, setState] = useState<StreamState>("connecting");
  const [steps, setSteps] = useState<readonly RecordedStep[]>([]);
  const [armed, setArmed] = useState<ArmedCredential>();
  const [pending, setPending] = useState(0);
  const [refusal, setRefusal] = useState<string>();
  const applications = useBrowsable();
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
      stage={browser === undefined ? null : <LiveView id={id} onEvent={told} onState={setState} send={send} armed={armed} disarm={() => setArmed(undefined)} />}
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
        close: () => ask(api.closeBrowser(id), () => (window.location.hash = browserHref())),
      }}
    />
  );
}
