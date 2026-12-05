import type { FormEvent, ReactNode } from "react";
import type { RecordedStep, Recording } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { browserHref, recordingTraceSrc, type ReplayStop } from "./browser-paths.ts";
import { BlockMaking, type BlockControls } from "./block-making.tsx";
import { RecordedSteps } from "./recorded-steps.tsx";
import type { MarkControls } from "./step-marking.tsx";

/** The longest request a person writes, as the instance takes it. */
const MAX_REQUEST = 4000;

/** How a person starts a session from a recording, which a static rendering of the screen has none of. */
export interface StartControls {
  /** Opens a session that asks what the person wrote, from the recording, about the step they point at when they do. */
  readonly start: (request: string, step?: number) => void;
  /** Whether an opening is under way. */
  readonly pending?: boolean;
  /** Why the instance refused the last opening, when it did. */
  readonly refusal?: string;
}

/** How a person replays a recording on a browser, which a static rendering of the screen has none of. */
export interface ReplayControls {
  /** Opens a browser on its application and environment, which replays it. */
  readonly replay: () => void;
  /** Whether the browser is opening. */
  readonly pending?: boolean;
  /** Why the instance refused to open it, when it did. */
  readonly refusal?: string;
}

/** What the screen of a recording is drawn from. */
export interface RecordingScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** What the instance told of the recording. */
  readonly recording: PolledState<Recording>;
  readonly controls?: StartControls;
  /** What marks the values of the steps, and why the instance refused the last mark, when it did. */
  readonly marking?: MarkControls & { readonly refusal?: string };
  readonly replaying?: ReplayControls;
  /** What makes a block of the recording. */
  readonly blocks?: BlockControls;
  /** Where its replay stopped, when the person comes from there: the request to the agents is about that step. */
  readonly stop?: ReplayStop;
}

/**
 * The form that asks the agents something from the recording, or from one of its steps: they take it as the preamble
 * of the tests and as context.
 */
function Ask({
  controls,
  steps,
  stop,
}: {
  readonly controls: StartControls | undefined;
  readonly steps: readonly RecordedStep[];
  readonly stop: ReplayStop | undefined;
}): ReactNode {
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const { elements } = event.currentTarget;
    const request = (elements.namedItem("request") as HTMLTextAreaElement).value.trim();
    const step = Number((elements.namedItem("step") as HTMLSelectElement).value);
    if (step === 0) controls?.start(request);
    else controls?.start(request, step);
  };
  return (
    <Card title={t("browser.recording.ask.title")} hint={t("browser.recording.ask.hint")}>
      <form className="recording-ask" onSubmit={submit}>
        <label>
          <span className="small muted">{t("browser.recording.ask.request")}</span>
          <textarea
            name="request"
            rows={3}
            required
            maxLength={MAX_REQUEST}
            placeholder={t("browser.recording.ask.placeholder")}
            defaultValue={stop === undefined ? undefined : t("browser.recording.ask.stopped", { ...stop })}
          />
        </label>
        <label>
          <span className="small muted">{t("browser.recording.ask.step")}</span>
          <select name="step" defaultValue={String(stop?.step ?? 0)}>
            <option value="0">{t("browser.recording.ask.whole")}</option>
            {steps.map(({ number, page }) => (
              <option key={number} value={number}>
                {number}. {page.title || page.url}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn primary" disabled={controls === undefined || controls.pending === true}>
          {controls?.pending === true ? t("browser.recording.ask.starting") : t("browser.recording.ask.submit")}
        </button>
      </form>
      {controls?.refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {controls.refusal}
        </p>
      )}
    </Card>
  );
}

/**
 * The screen of a recording: its application and environment, when it ran, what the person asks the agents from it,
 * the block they make of it, its steps with their code and the marks of their values, and its trace.
 *
 * @param props - The name of the project, what the instance told of the recording, what starts a session from it, what
 * marks its steps, what makes a block of it, and what replays it.
 * @returns The screen.
 */
export function RecordingScreen({ project, recording, controls, marking, blocks, replaying, stop }: RecordingScreenProps): ReactNode {
  const title = t("browser.recording.title");
  const crumbs = [{ label: project }, { label: t("browser.recording.back"), href: browserHref() }, { label: title }];
  const { value } = recording;
  if (value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("browser.recording.reading")}>
          <span role="status">{recording.unread ?? t("browser.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  const { id, application, environment, startedAt, stoppedAt, steps } = value;
  return (
    <Page
      crumbs={crumbs}
      title={title}
      hint={t("browser.recording.of", { application, environment, start: dateText(startedAt), stop: dateText(stoppedAt) })}
      actions={
        <>
          <button type="button" className="btn primary" disabled={replaying === undefined || replaying.pending === true} onClick={() => replaying?.replay()}>
            <Icon name="play" />
            {replaying?.pending === true ? t("browser.recording.replay.opening") : t("browser.recording.replay.action")}
          </button>
          <a className="btn" href={recordingTraceSrc(id)} target="_blank" rel="noreferrer">
            {t("browser.recordings.trace")}
          </a>
        </>
      }
    >
      {replaying?.refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {replaying.refusal}
        </p>
      )}
      <Ask controls={controls} steps={steps} stop={stop} />
      <BlockMaking controls={blocks} />
      <Card title={t("browser.recordings.steps", { count: steps.length })} {...(marking === undefined ? {} : { hint: t("browser.recording.marks.hint") })}>
        {marking?.refusal !== undefined && (
          <p className="browser-refusal small" role="alert">
            {marking.refusal}
          </p>
        )}
        <RecordedSteps steps={steps} {...(marking === undefined ? {} : { marking })} />
      </Card>
    </Page>
  );
}
