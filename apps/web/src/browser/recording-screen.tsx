import type { ReactNode } from "react";
import type { Recording } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { browserHref, recordingTraceSrc } from "./browser-paths.ts";
import { RecordedSteps } from "./recorded-steps.tsx";

/**
 * The screen of a recording: its application and environment, when it ran, its steps with their code, and its trace.
 *
 * @param props - The name of the project, and what the instance told of the recording.
 * @returns The screen.
 */
export function RecordingScreen({ project, recording }: { readonly project: string; readonly recording: PolledState<Recording> }): ReactNode {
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
        <a className="btn" href={recordingTraceSrc(id)} target="_blank" rel="noreferrer">
          {t("browser.recordings.trace")}
        </a>
      }
    >
      <Card title={t("browser.recordings.steps", { count: steps.length })}>
        <RecordedSteps steps={steps} />
      </Card>
    </Page>
  );
}
