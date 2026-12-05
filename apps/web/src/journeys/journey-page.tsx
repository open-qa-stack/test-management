import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { useRelaunch } from "../tests/use-relaunch.ts";
import { JourneyScreen } from "./journey-screen.tsx";
import { shownAddresses, type Reaches } from "./journey-verdict.ts";

/**
 * The screen of a journey in a browser: it keeps the journey in step with the instance, reads it again as each launch
 * ends, runs it again on demand, and asks whether each address of its applications answers, once per environment shown.
 *
 * @param props - The name of the project, and the path of the journey.
 * @returns The screen.
 */
export function JourneyPage({ project, path }: { readonly project: string; readonly path: string }): ReactNode {
  const relaunch = useRelaunch([path]);
  const [retries, setRetries] = useState(0);
  const journey = usePolled(() => api.journey(path), `journey:${path}:${relaunch.endedAt}:${retries}`);
  const tests = usePolled(() => api.tests(), "tests");
  const [reaches, setReaches] = useState<Reaches>({});
  const urls = journey.value === undefined ? [] : [...new Set(shownAddresses(journey.value).values())];
  const asked = urls.join(" ");
  useEffect(() => {
    for (const url of asked === "" ? [] : asked.split(" ")) {
      setReaches((before) => ({ ...before, [url]: { at: new Date().toISOString() } }));
      void api.checkAddress(url).then(
        (check) => setReaches((before) => ({ ...before, [url]: { check, at: new Date().toISOString() } })),
        () => setReaches((before) => ({ ...before, [url]: { check: { state: "unreachable", url }, at: new Date().toISOString() } })),
      );
    }
  }, [asked]);
  const title = tests.value?.find((test) => test.path === path)?.title;
  return (
    <JourneyScreen
      project={project}
      path={path}
      {...(title === undefined ? {} : { title })}
      journey={journey}
      reaches={reaches}
      controls={{ relaunch: relaunch.state, onLaunch: relaunch.onLaunch, retry: () => setRetries((count) => count + 1) }}
    />
  );
}
