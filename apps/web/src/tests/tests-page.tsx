import { useEffect, useMemo, useReducer, type ReactNode } from "react";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { parseRoute, type Route } from "../routing/route.ts";
import { shownTests, testsHref, TestsScreen, verdictOf, type TestsControls } from "./tests-screen.tsx";
import { INITIAL_TESTS, testsAfter } from "./tests-state.ts";
import { TestsSync } from "./tests-sync.ts";
import { useRelaunch } from "./use-relaunch.ts";

/**
 * The screen of the tests in a browser: it keeps the tests of the repository and what came of each last in step with
 * the instance, narrows them to the words the person searched, which it writes in the address, keeping the other
 * filters, groups them as the person chooses, and runs every test again, or the files of the tests that failed.
 *
 * @param props - The name of the project, and where the console is.
 * @returns The screen.
 */
export function TestsPage({ project, route }: { readonly project: string; readonly route: Route }): ReactNode {
  const [state, dispatch] = useReducer(testsAfter, INITIAL_TESTS);
  const sync = useMemo(() => new TestsSync(api, dispatch), []);
  useEffect(() => sync.read(), [sync]);
  const verdicts = usePolled(() => api.testVerdicts(), "verdicts").value ?? [];
  const failing = [...new Set((state.tests ?? []).filter((test) => verdictOf(test, verdicts) === "failed").map((test) => test.path))];
  const relaunch = useRelaunch(failing);
  // Every file of the repository runs again: the launch names them all, so that it is told apart from that of the failures.
  const relaunchAll = useRelaunch([...new Set((state.tests ?? []).map((test) => test.path))]);
  // The files of the folder the tree chose, and that of the test previewed, run again on their own.
  const folder = useRelaunch([...new Set(shownTests(state.tests ?? [], route, verdicts).map((test) => test.path))]);
  const previewed = useRelaunch(
    (state.tests ?? [])
      .filter((test) => test.path === route.query["test"])
      .map((test) => test.path)
      .slice(0, 1),
  );
  const controls: TestsControls = {
    search: (event) => {
      event.preventDefault();
      const words = (event.currentTarget.elements.namedItem("q") as HTMLInputElement).value.trim();
      // The address is read when the person acts: a filter chosen just before may not be drawn yet.
      const { app, domain, level, outcome, type, group, by } = parseRoute(window.location.hash).query;
      window.location.hash = testsHref({ app, domain, level, outcome, type, group, by, search: words });
    },
    group: (event) => {
      const { app, domain, level, outcome, type, q: search, by } = parseRoute(window.location.hash).query;
      // Grouped by functionality within a domain, by domain within an application, by application otherwise, unless told otherwise, which the address leaves out.
      const chosen = event.currentTarget.value;
      const group = chosen === (domain !== undefined ? "feature" : app !== undefined ? "domain" : "application") ? undefined : chosen;
      window.location.hash = testsHref({ app, domain, level, outcome, type, search, group, by });
    },
  };
  return (
    <TestsScreen
      project={project}
      route={route}
      state={state}
      controls={controls}
      verdicts={verdicts}
      relaunch={relaunch.state}
      onRelaunch={relaunch.onLaunch}
      relaunchAll={relaunchAll.state}
      onRelaunchAll={relaunchAll.onLaunch}
      folder={folder}
      previewed={previewed}
    />
  );
}
