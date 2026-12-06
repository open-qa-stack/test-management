import { Button, Card, Icon, IconButton, OutcomeBadge, Status, Tag } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { LaunchRequest, QaView, RepositoryTest, ResultReading, TestReading } from "@open-qa-stack/domain/sessions";
import { API_BASE } from "../api/api-client.ts";
import type { PolledState } from "../api/polled-state.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { levelName, statusName, type Status as StatusWord } from "../i18n/vocabulary.ts";
import { ApplicationLabel } from "../applications/application-label.tsx";
import { TestRelaunch, type RelaunchState } from "../tests/test-relaunch.tsx";
import { hrefTo } from "../routing/route.ts";
import { testHref } from "../tests/tests-paths.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { EXECUTIONS_PATH, executionHref, traceHref, traceViewerSrc } from "./executions-paths.ts";
import { ResultAnalysis } from "./result-analysis.tsx";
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
  /** The tests of the repository, which tell the level and the applications of this one; none until they are read. */
  readonly tests?: readonly RepositoryTest[];
  /** Where the relaunch of the test stands, when the screen offers it. */
  readonly relaunch?: RelaunchState;
  /** Runs the test again, against the environment chosen, if any. */
  readonly onRelaunch?: (where: Pick<LaunchRequest, "environment">) => void;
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

/** The tone of each way Playwright says a test ended, for those a badge of an outcome does not draw. */
const TONES = { flaky: "warn", skipped: "neutral" } as const;

/** How the test ended, as a badge: an outcome with its icon for a failure or a success, a status otherwise. */
function OutcomeOf({ view }: { readonly view: QaView }): ReactNode {
  const status = STATUSES[view.status];
  if (status === "failed" || status === "passed") return <OutcomeBadge outcome={status}>{statusName(status)}</OutcomeBadge>;
  return <Status tone={TONES[view.status as keyof typeof TONES]}>{statusName(status)}</Status>;
}

/** What the head of the screen tells of the test, under its title: how it ended, its level, the applications it goes through. */
function Facts({ view, test }: { readonly view: QaView; readonly test: RepositoryTest | undefined }): ReactNode {
  return (
    <span className="result-facts">
      <OutcomeOf view={view} />
      {test?.level !== undefined && <Tag>{levelName(test.level)}</Tag>}
      {test?.applications.map((application) => (
        <ApplicationLabel key={application} id={application} />
      ))}
    </span>
  );
}

/** What the card of what happened tells: how the test ended, where, what it expected and found, and what to do of it. */
interface HappenedProps {
  readonly view: QaView;
  readonly place: Place;
  readonly traced: boolean;
  readonly recorder: RecordControls | undefined;
}

/**
 * What happened, on the first card: where the test failed, in the tone of the failure, what it expected and received;
 * or how it went through its steps; then what keeps its run as a recording, and the report of a defect when it failed.
 */
function Happened({ view, place, traced, recorder }: HappenedProps): ReactNode {
  const failed = view.status === "unexpected";
  return (
    <Card padding="lg">
      <section className="result-happened" aria-label={t("result.outcome")}>
        <span className="result-happened-label">{t("result.happened")}</span>
        <b className={failed ? "result-happened-title oq-text-ko" : "result-happened-title"}>{outcomeText(view)}</b>
        {view.failedStep !== undefined && <Comparison expected={view.expected} received={view.received} />}
        {(traced || failed) && (
          <div className="result-actions">
            {failed && <Button href={reportHref(place.path)}>{t("result.report")}</Button>}
            {traced && (
              <Button disabled={recorder === undefined || recorder.pending === true} {...(recorder === undefined ? {} : { onClick: recorder.record })}>
                {recorder?.pending === true ? t("result.recording.pending") : t("result.recording.action")}
              </Button>
            )}
          </div>
        )}
        {recorder?.refusal !== undefined && (
          <p className="result-refusal" role="alert">
            {recorder.refusal}
          </p>
        )}
      </section>
    </Card>
  );
}

/** The trace of the run, on a card, embedded, to open over the whole window or in a tab of its own. */
function Trace({ place, title }: { readonly place: Place; readonly title: string }): ReactNode {
  const src = traceViewerSrc(place.id, place.path);
  return (
    <Card
      padding="lg"
      title={t("result.trace.title")}
      description={t("result.trace.note")}
      actions={
        <span className="result-trace-actions">
          <Button icon="expand" href={traceHref(place.id, place.path)}>
            {t("result.trace.open")}
          </Button>
          <IconButton icon="external" label={t("trace.newTab")} href={src} newTab framed />
        </span>
      }
    >
      <iframe className="result-trace-frame" src={src} title={t("trace.frame", { title })} loading="lazy" />
      <span className="result-trace-phone">
        <Button icon="expand" href={src} newTab block>
          {t("result.trace.openTab")}
        </Button>
      </span>
    </Card>
  );
}

/** The steps of the test, on a card: the way it goes when it goes through several applications, its steps otherwise. */
function Journey({
  view,
  place,
  shown,
  test,
}: {
  readonly view: QaView;
  readonly place: Place;
  readonly shown: number | undefined;
  readonly test: RepositoryTest | undefined;
}): ReactNode {
  const steps = numbered(view);
  const applications = test?.applications.length ?? 0;
  const facts = [t("tests.steps", { count: steps.length }), ...(applications > 1 ? [t("result.applications", { count: applications })] : [])].join(" · ");
  return (
    <Card padding="lg" title={applications > 1 ? t("result.journey") : t("test.steps")} actions={<span className="result-journey-facts">{facts}</span>}>
      {steps.length === 0 ? (
        <EmptyState title={t("test.noStep")} />
      ) : (
        <div className="result-steps">
          <StepRows view={view} place={place} {...(shown === undefined ? {} : { shown })} />
        </div>
      )}
    </Card>
  );
}

/** The page at a step, as the run captured it, whole width. */
function Screen({ step, place }: { readonly step: NumberedStep; readonly place: Place }): ReactNode {
  const src = captureSrc(place.id, place.path, step.number);
  return (
    <Card padding="none" title={t("test.screenAt", { number: step.number })}>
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
    <Card padding="none" title={t("result.exchangeAt", { number: step.number })}>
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
    <details className="result-details">
      <summary>
        <Icon name="chevron-right" size={16} />
        <span className="result-details-title">{t("technicalDetails")}</span>
        <span className="result-details-note">{t("result.detailsNote")}</span>
      </summary>
      {error !== undefined && <pre className="mono">{error}</pre>}
      {stack !== undefined && <pre className="mono">{stack}</pre>}
      {[...stdout, ...stderr].length > 0 && <pre className="mono">{[...stdout, ...stderr].join("")}</pre>}
      <ul className="mono">
        {files.map((file) => (
          <li key={file}>{file}</li>
        ))}
      </ul>
    </details>
  );
}

/** The test read in steps: what happened, what the analyst read of it, its trace, its steps, the page at one of them, and its details. */
function Reading({
  asked,
  reading,
  test,
  title,
  ...happened
}: HappenedProps & {
  readonly asked: number | undefined;
  readonly reading: ResultReading | undefined;
  readonly test: RepositoryTest | undefined;
  readonly title: string;
}): ReactNode {
  const { place, view, traced } = happened;
  const steps = numbered(view);
  const shown = shownStep(view, asked);
  const step = steps.find((candidate) => candidate.number === shown);
  return (
    <div className="result-layout">
      <div className="result-main">
        <div className="result-part result-part-happened">
          <Happened {...happened} />
        </div>
        {reading !== undefined && (
          <div className="result-part result-part-analysis">
            <ResultAnalysis reading={reading} />
          </div>
        )}
        <div className="result-part result-part-steps">
          <Journey view={view} place={place} shown={shown} test={test} />
        </div>
        <div className="result-part result-part-details">
          <Details view={view} path={place.path} />
        </div>
      </div>
      <div className="result-part result-side">
        {traced && <Trace place={place} title={title} />}
        {step !== undefined && (step.exchange === undefined ? <Screen step={step} place={place} /> : <Exchange step={step} />)}
      </div>
    </div>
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
export function ResultScreen({ project, id, path, step, state, reading: read, recorder, tests = [], relaunch, onRelaunch }: ResultScreenProps): ReactNode {
  const reading = state.value;
  const view = reading?.view;
  const title = view?.id.split(" › ").at(-1) ?? path;
  const test = view === undefined ? undefined : tests.find((candidate) => candidate.path === path && view.id.endsWith(candidate.title));
  const ran = reading?.ranAt === undefined ? id : dateText(reading.ranAt);
  return (
    <Page
      crumbs={[{ label: project }, { label: t("executions.title"), href: hrefTo(EXECUTIONS_PATH) }, { label: ran, href: executionHref(id) }, { label: title }]}
      title={title}
      {...(view === undefined ? {} : { hint: <Facts view={view} test={test} /> })}
      actions={
        <span className="result-head-actions">
          <Button variant="ghost" href={testHref(path)}>
            {t("result.card")}
          </Button>
          {relaunch !== undefined && onRelaunch !== undefined && (
            <TestRelaunch state={relaunch} onLaunch={onRelaunch} several={{ label: t("result.replay"), note: t("result.replayNote"), secondary: true }} />
          )}
        </span>
      }
    >
      {reading === undefined ? (
        <EmptyState title={t("test.reading")}>
          <span role="status">{state.unread ?? t("test.readingNote")}</span>
        </EmptyState>
      ) : view === undefined ? (
        <EmptyState title={t("result.gone")}>{t("result.goneNote")}</EmptyState>
      ) : (
        <Reading place={{ id, path }} view={view} asked={step} traced={reading.traced === true} reading={read} recorder={recorder} test={test} title={title} />
      )}
    </Page>
  );
}
