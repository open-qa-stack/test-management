import { useState, type ReactNode } from "react";
import type { DefectStatus } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import type { Route } from "../routing/route.ts";
import { defectViewOf } from "./defects-paths.ts";
import { failingTests } from "../tests/failing-tests.ts";
import { DefectsScreen, type FailingTests } from "./defects-screen.tsx";

/**
 * The screen of the defects in a browser: it keeps them in step with the instance, and moves one as the person asks,
 * from the version shown, reading them again once it is moved, or once the move is refused for a version another move replaced.
 *
 * @param props - The name of the project, and where the console is.
 * @returns The screen.
 */
export function DefectsPage({ project, route }: { readonly project: string; readonly route: Route }): ReactNode {
  const [changed, setChanged] = useState(0);
  const [moving, setMoving] = useState<{ readonly pending?: string; readonly refusal?: string }>({});
  const defects = usePolled(() => api.defects(), `defects:${changed}`);
  // The tests a defect is reported from: those that failed the last time they ran, as of the latest execution.
  const failing = usePolled(async (): Promise<FailingTests | undefined> => {
    const [verdicts, page] = await Promise.all([api.testVerdicts(), api.executionPage({ limit: 1 })]);
    const count = failingTests(verdicts);
    const latest = page.items[0];
    return count === 0 || latest === undefined ? undefined : { count, ranAt: latest.ranAt };
  }, "defects-failing");
  const change = (id: string, status: DefectStatus): void => {
    setMoving({ pending: id });
    // A defect is moved from its line, which the list shows.
    const { version } = defects.value!.items.find((defect) => defect.id === id)!;
    api.changeDefect(id, status, version).then(
      () => {
        setMoving({});
        setChanged((count) => count + 1);
      },
      (error: ApiError) => {
        setMoving({ refusal: error.message });
        // A move made from a version another replaced is not made again: the defects are read again, as they stand.
        if (error.code === "stale_version") setChanged((count) => count + 1);
      },
    );
  };
  return (
    <DefectsScreen
      project={project}
      view={defectViewOf(route)}
      defects={defects}
      controls={{ change, ...moving }}
      {...(failing.value === undefined ? {} : { failing: failing.value })}
    />
  );
}
