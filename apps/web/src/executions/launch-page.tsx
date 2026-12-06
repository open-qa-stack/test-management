import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { executionHref } from "./executions-paths.ts";
import { launchEnvironmentsOf, type LaunchEnvironment, type LaunchScope } from "./launch-selection.ts";
import { LaunchScreen, type LaunchAsked } from "./launch-screen.tsx";

/** How often the launch that runs is read again, in milliseconds. */
const LAUNCH_PAUSE_MS = 1500;

/**
 * The screen that launches tests, in a browser: it reads the tests of the repository, what came of each last and the
 * environments declared, launches those the person chose, and follows the launch that runs, then opens, in its place,
 * the execution it kept.
 *
 * @param props - The name of the project, and the tests the launch is made of, as the address says.
 * @returns The screen.
 */
export function LaunchPage({ project, scope = "all" }: { readonly project: string; readonly scope?: LaunchScope }): ReactNode {
  const state = usePolled(() => api.launches(), "launches", LAUNCH_PAUSE_MS);
  const campaigns = usePolled(() => api.campaigns(), "campaigns");
  const tests = usePolled(() => api.tests(), "tests");
  const verdicts = usePolled(() => api.testVerdicts(), `verdicts:${state.value?.last?.endedAt}`);
  const [environments, setEnvironments] = useState<readonly LaunchEnvironment[]>([]);
  const [environment, setEnvironment] = useState<string>();
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [asked, setAsked] = useState<LaunchAsked>({ pending: false });
  useEffect(() => {
    // Without a configuration, no environment is offered, and nothing can be launched.
    void api.configuration().then(
      (view) => setEnvironments(launchEnvironmentsOf(view)),
      () => setEnvironments([]),
    );
  }, []);
  const followed = useRef<string>(undefined);
  const { running, last } = state.value ?? {};
  useEffect(() => {
    if (running !== undefined) followed.current = running.startedAt;
    else if (last?.execution !== undefined && last.startedAt === followed.current) window.location.replace(executionHref(last.execution));
  }, [running, last]);
  return (
    <LaunchScreen
      project={project}
      state={state}
      campaigns={campaigns.value?.items ?? []}
      launcher={{
        tests,
        verdicts: verdicts.value ?? [],
        environments,
        scope,
        environment,
        unticked,
        asked,
        onEnvironment: setEnvironment,
        onApplication: (id, ticked) => {
          const next = new Set(unticked);
          next[ticked ? "delete" : "add"](id);
          setUnticked(next);
        },
        onLaunch: (paths, where) => {
          setAsked({ pending: true });
          api.launch({ paths, environment: where }).then(
            (started) => {
              followed.current = started.startedAt;
              setAsked({ pending: false });
            },
            (error: ApiError) => setAsked({ pending: false, refusal: error.message }),
          );
        },
      }}
    />
  );
}
