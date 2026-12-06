import { Stat } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { resultChange, type Execution, type ExecutionResult } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { statusCount } from "../i18n/vocabulary.ts";
import { executionDuration } from "./execution-text.ts";
import type { ExecutionView } from "./execution-view.ts";
import { executionHref } from "./executions-paths.ts";

/** What the figures of an execution are drawn from. */
export interface ExecutionTilesProps {
  readonly execution: Execution;
  /** The view of its tests shown, which the figure that counts it marks. */
  readonly shown: ExecutionView;
  /** The words its tests are narrowed to, kept by the figures that lead to a view. */
  readonly search: string;
}

/**
 * The figures of an execution: how many tests passed, at once or on a retry, and what part of them, how many failed, were
 * skipped, or were fixed, each with what to know of it, and how long they took together. Those that failed and those
 * that were fixed lead to the view of their tests.
 */
export function ExecutionTiles({ execution, shown, search }: ExecutionTilesProps): ReactNode {
  const { results } = execution;
  const count = (kept: (result: ExecutionResult) => boolean): number => results.filter(kept).length;
  const flaky = count(({ verdict }) => verdict === "flaky");
  const passed = count(({ verdict }) => verdict === "passed") + flaky;
  const news = count((result) => resultChange(result) === "new_failure");
  const percent = results.length === 0 ? undefined : t("execution.tiles.percent", { percent: Math.round((passed / results.length) * 100) });
  const notes = [percent, flaky === 0 ? undefined : statusCount("flaky", flaky)].filter((part) => part !== undefined);
  const leading = (view: ExecutionView) => ({ href: executionHref(execution.id, view, search), current: shown === view });
  return (
    <div className="exec-tiles">
      <Stat label={t("execution.tiles.passed")} value={passed} tone="ok" {...(notes.length === 0 ? {} : { note: notes.join(" · ") })} />
      <Stat
        label={t("execution.tiles.failed")}
        value={count(({ verdict }) => verdict === "failed")}
        tone="ko"
        {...leading("attention")}
        {...(news === 0 ? {} : { note: t("execution.tiles.new", { count: news }) })}
      />
      <Stat label={t("execution.tiles.skipped")} value={count(({ verdict }) => verdict === "skipped")} />
      <Stat
        label={t("execution.tiles.fixed")}
        value={count((result) => resultChange(result) === "fixed")}
        note={t("execution.tiles.fixedNote")}
        {...leading("fixed")}
      />
      <Stat label={t("execution.tiles.duration")} value={executionDuration(execution)} note={t("executions.tests", { count: results.length })} />
    </div>
  );
}
