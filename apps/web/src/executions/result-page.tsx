import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { recordingHref } from "../browser/browser-paths.ts";
import { useRelaunch } from "../tests/use-relaunch.ts";
import { hearShortcuts } from "../ui/shortcuts.ts";
import { resultHref } from "./executions-paths.ts";
import { ResultScreen, stepBeside } from "./result-screen.tsx";

/**
 * The screen of what came of a test in an execution, in a browser: it keeps the test in steps in step with the instance,
 * with what the analyst read of a failure and the tests of the repository, runs it again on demand, goes from a step to the next with the arrows of the keyboard, and keeps the
 * run as a recording, which it then opens.
 *
 * @param props - The name of the project, the execution and the path of the test, and the step whose page the address asks to show.
 * @returns The screen.
 */
export function ResultPage({
  project,
  id,
  path,
  step,
}: {
  readonly project: string;
  readonly id: string;
  readonly path: string;
  readonly step?: number;
}): ReactNode {
  const state = usePolled(() => api.testReading(path, id), `${id}:${path}`);
  // What the analyst read of a failure is kept with the result, which the executions of the test give.
  const executions = usePolled(() => api.testExecutions(path), path);
  const reading = executions.value?.find((execution) => execution.id === id)?.result.reading;
  const [recording, setRecording] = useState<{ readonly pending?: boolean; readonly refusal?: string }>({});
  const record = (): void => {
    setRecording({ pending: true });
    api.recordRun(path, id).then(
      (kept) => (window.location.hash = recordingHref(kept.id)),
      (error: ApiError) => setRecording({ refusal: error.message }),
    );
  };
  const tests = usePolled(() => api.tests(), "tests");
  const relaunch = useRelaunch([path]);
  const view = state.value?.view;
  const moved = useRef(false);
  useEffect(() => {
    if (view === undefined) return undefined;
    const go = (by: -1 | 1): void => {
      const next = stepBeside(view, step, by);
      if (next === undefined) return;
      moved.current = true;
      // The steps gone through leave one entry of the history: Back leaves the test.
      window.location.replace(resultHref(id, path, next));
    };
    return hearShortcuts(document, { ArrowLeft: () => go(-1), ArrowRight: () => go(1) });
  }, [view, step, id, path]);
  useEffect(() => {
    // The step an arrow went to takes the focus, so that a screen reader says it and it is in sight.
    if (moved.current) document.querySelector<HTMLElement>(".test-step.on")?.focus();
    moved.current = false;
  }, [step]);
  return (
    <ResultScreen
      project={project}
      id={id}
      path={path}
      state={state}
      recorder={{ record, ...recording }}
      reading={reading}
      tests={tests.value ?? []}
      relaunch={relaunch.state}
      onRelaunch={relaunch.onLaunch}
      {...(step === undefined ? {} : { step })}
    />
  );
}
