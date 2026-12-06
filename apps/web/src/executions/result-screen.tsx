import { Status } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { QaView, ResultReading, TestReading } from "@open-qa-stack/domain/sessions";
import { API_BASE } from "../api/api-client.ts";
import type { PolledState } from "../api/polled-state.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { statusName, type Status as StatusWord } from "../i18n/vocabulary.ts";
import { hrefTo } from "../routing/route.ts";
import { FailureReadingNote } from "../tests/failure-reading-note.tsx";
import { testHref } from "../tests/tests-paths.ts";
import { Card } from "../ui/card.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { EXECUTIONS_PATH, executionHref, traceHref } from "./executions-paths.ts";
import { Comparison, numbered, outcomeText, reportHref, StepRows, type NumberedStep, type Place } from "./test-run.tsx";

/** The address of the capture of a step in the run of an execution, as the instance serves it. */
function captureSrc(id: string, path: string, step: number): string {
  return `${API_BASE}/tests/capture?${new URLSearchParams({ path, step: String(step), execution: id }).toString()}`;
}

/** What the screen of what came of a test in an execution is drawn from. */
export interface ResultScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** The identifier of the execution, as the address gives it. */
  readonly id: string;
  /** The path of the test, as the address gives it. */
  readonly path: string;
  /** The step whose page the address asks to show; the one that failed, or the last captured, by default. */
  readonly step?: number;
  /** What the instance told of the test in that execution. */
  readonly state: PolledState<TestReading>;
  /** What the analyst read of its failure, when it read it. */
  readonly reading?: ResultReading | undefined;
  /** What keeps the run as a recording, which a static rendering of the screen has none of. */
  readonly recorder?: RecordControls;
}

/** How a person keeps the run of a test as a recording, to replay it, ask the agents from it or make a block of it. */
export interface RecordControls {
  /** Keeps the recording, then opens it. */
  readonly record: () => void;
  /** Whether it is being kept. */
  readonly pending?: boolean;
  /** Why the instance refused to keep it, when it did. */
  readonly refusal?: string;
}

/**
 * The step whose page the screen shows: the one the address asks for when the test has it; otherwise the step that
 * failed, or else the last one captured or that exchanged with an API, or else the first.
 */
function shownStep(view: QaView, asked: number | undefined): number | undefined {
  const steps = numbered(view);
  if (steps.some((step) => step.number === asked)) return asked;
  return view.failedStep ?? steps.findLast((step) => step.capture !== undefined || step.exchange !== undefined)?.number ?? steps[0]?.number;
}

/**
 * The step before or after the one the screen shows.
 *
 * @param view - The test read in steps.
 * @param asked - The step the address asks to show.
 * @param by - How far: `-1` for the step before, `1` for the one after.
 * @returns Its number; `undefined` past the first or the last step.
 */
export function stepBeside(view: QaView, asked: number | undefined, by: -1 | 1): number | undefined {
  const steps = numbered(view);
  const shown = shownStep(view, asked);
  return steps[steps.findIndex((step) => step.number === shown) + by]?.number;
}

/** The status of each way Playwright says a test ended, as every screen names it. */
const STATUSES: Readonly<Record<QaView["status"], StatusWord>> = { expected: "passed", unexpected: "failed", flaky: "flaky", skipped: "skipped" };

/** What the head of the screen tells: how the test ended, where, what the analyst read of it, and what keeps it as a recording. */
interface OutcomeProps {
  readonly view: QaView;
  readonly place: Place;
  readonly traced: boolean;
  readonly reading: ResultReading | undefined;
  readonly recorder: RecordControls | undefined;
}

/**
 * How the test ended in the execution, at the head of the screen: where it failed and what it expected and received,
 * in the tone of the failure, with what the analyst read of it, or how it went through its steps; then its trace,
 * the action a person takes first, what keeps its run as a recording, and the report of a defect when it failed.
 */
function Outcome({ view, place, traced, reading, recorder }: OutcomeProps): ReactNode {
  const failed = view.status === "unexpected";
  const tone = failed ? "ko" : view.status === "flaky" ? "warn" : view.status === "skipped" ? "neutral" : "ok";
  return (
    <section className={`run-outcome ${tone}`} aria-label={t("result.outcome")}>
      <header className="run-outcome-head">
        <Status tone={tone}>{statusName(STATUSES[view.status])}</Status>
        <b>{outcomeText(view)}</b>
      </header>
      {view.failedStep !== undefined && <Comparison expected={view.expected} received={view.received} />}
      <FailureReadingNote reading={reading} />
      {(traced || failed) && (
        <div className="run-outcome-actions">
          {traced && (
            <>
              <a className="btn primary" href={traceHref(place.id, place.path)}>
                {t("trace.openPlaywright")}
              </a>
              <button type="button" className="btn" disabled={recorder === undefined || recorder.pending === true} onClick={recorder?.record}>
                {recorder?.pending === true ? t("result.recording.pending") : t("result.recording.action")}
              </button>
            </>
          )}
          {failed && (
            <a className="btn" href={reportHref(place.path)}>
              {t("result.report")}
            </a>
          )}
        </div>
      )}
      {recorder?.refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {recorder.refusal}
        </p>
      )}
    </section>
  );
}

/** The page at a step, as the run captured it, whole width. */
function Screen({ step, place }: { readonly step: NumberedStep; readonly place: Place }): ReactNode {
  const src = captureSrc(place.id, place.path, step.number);
  return (
    <Card title={t("test.screenAt", { number: step.number })}>
      {step.capture === undefined ? (
        <p className="test-compare small muted">{t("test.noCapture")}</p>
      ) : (
        <>
          <img className="test-capture" src={src} alt={t("test.capture", { number: step.number })} />
          <a className="test-capture-open" href={src} target="_blank" rel="noopener">
            {t("result.enlarge")} ↗
          </a>
        </>
      )}
    </Card>
  );
}

/**
 * What a step of a test of an API exchanged with it, whole width, in place of the page: the method and the path of its
 * last call, the status the API answered, then the whole body it answered.
 */
function Exchange({ step }: { readonly step: NumberedStep }): ReactNode {
  const { method, url, status, body } = step.exchange!;
  const address = new URL(url);
  return (
    <Card title={t("result.exchangeAt", { number: step.number })}>
      <p className="row test-exchange-call">
        <span className="grow mono">
          <b>{method}</b> {`${address.pathname}${address.search}`}
        </span>
        <Status tone="outline">{t("result.status", { status })}</Status>
      </p>
      {body === undefined ? (
        <p className="test-compare small muted">{t("result.noBody")}</p>
      ) : (
        <pre className="mono test-exchange-body" aria-label={t("result.body")}>
          {JSON.stringify(body, null, 2)}
        </pre>
      )}
    </Card>
  );
}

/** What the reporter tells besides the steps, folded: the file of the test, the whole error, the stack, the outputs and the files the runner kept. */
function Details({ view, path }: { readonly view: QaView; readonly path: string }): ReactNode {
  const { error, stack, stdout, stderr, trace, errorContext } = view.details;
  const files = [path, ...[trace, errorContext, ...view.details.screenshots].filter((file) => file !== undefined)];
  return (
    <details className="test-details">
      <summary>{t("technicalDetails")}</summary>
      {error !== undefined && <pre className="mono">{error}</pre>}
      {stack !== undefined && <pre className="mono">{stack}</pre>}
      {[...stdout, ...stderr].length > 0 && <pre className="mono">{[...stdout, ...stderr].join("")}</pre>}
      <ul className="small mono">
        {files.map((file) => (
          <li key={file}>{file}</li>
        ))}
      </ul>
    </details>
  );
}

/** The test read in steps: how it ended, what it expected and found, its steps, the page at one of them, and its details. */
function Reading({ asked, ...outcome }: OutcomeProps & { readonly asked: number | undefined }): ReactNode {
  const { place, view } = outcome;
  const steps = numbered(view);
  const shown = shownStep(view, asked);
  const step = steps.find((candidate) => candidate.number === shown);
  return (
    <>
      <Outcome {...outcome} />
      <div className="test-reading">
        <Card
          title={t("test.steps")}
          hint={t("tests.steps", { count: steps.length })}
          {...(steps.length > 1 ? { aside: <span className="keys small muted">{t("test.stepKeys")}</span> } : {})}
        >
          {steps.length === 0 && <EmptyState title={t("test.noStep")} />}
          <StepRows view={view} place={place} {...(shown === undefined ? {} : { shown })} />
        </Card>
        {step !== undefined && (step.exchange === undefined ? <Screen step={step} place={place} /> : <Exchange step={step} />)}
      </div>
      <Details view={view} path={place.path} />
    </>
  );
}

/**
 * The screen of what came of a test in an execution, read as a person checks it: how it ended and where it failed,
 * what it expected and what it found, its trace to open first when its run kept one, its steps, and the page at one
 * of them, the one that failed by default, to enlarge — or, for a test of an API, what that step sent and the API answered; the mechanics folded.
 * What the analyst read of a failure is said beside it, as coming from an agent. A run that kept a trace is kept as a
 * recording on demand, to replay it, ask the agents from it or make a block of it. It leads to the card of the test,
 * where a defect of a failure is reported, and back to the execution.
 *
 * @param props - The name of the project, the execution and the path of the test, the step the address asks to show,
 * what the instance told, what the analyst read, and what keeps the run as a recording.
 * @returns The screen.
 */
export function ResultScreen({ project, id, path, step, state, reading: read, recorder }: ResultScreenProps): ReactNode {
  const reading = state.value;
  const title = reading?.view?.id.split(" › ").at(-1) ?? path;
  const ran = reading?.ranAt === undefined ? id : dateText(reading.ranAt);
  return (
    <Page
      crumbs={[{ label: project }, { label: t("executions.title"), href: hrefTo(EXECUTIONS_PATH) }, { label: ran, href: executionHref(id) }, { label: title }]}
      title={title}
    >
      <p className="small">
        <a href={testHref(path)}>{t("result.card")}</a>
      </p>
      {reading === undefined ? (
        <EmptyState title={t("test.reading")}>
          <span role="status">{state.unread ?? t("test.readingNote")}</span>
        </EmptyState>
      ) : reading.view === undefined ? (
        <EmptyState title={t("result.gone")}>{t("result.goneNote")}</EmptyState>
      ) : (
        <Reading place={{ id, path }} view={reading.view} asked={step} traced={reading.traced === true} reading={read} recorder={recorder} />
      )}
    </Page>
  );
}
