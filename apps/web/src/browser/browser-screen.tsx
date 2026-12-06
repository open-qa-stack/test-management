import { Card as DsCard, Icon, Status } from "@open-qa-stack/ui";
import type { FormEvent, ReactNode } from "react";
import type { RecordingSummary, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { ApplicationMark } from "../applications/application-mark.tsx";
import { APPLICATIONS } from "../applications/application-paths.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { Card } from "../ui/card.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { browserHref, recordingHref, recordingTraceSrc, type BrowsableApplication } from "./browser-paths.ts";

/** What separates an application from its environment in the value of a choice. */
const SEPARATOR = "\n";

/** How a person opens a browser, which a static rendering of the screen has none of. */
export interface OpeningControls {
  readonly open: (application: string, environment: string) => void;
  /** Whether an opening is under way. */
  readonly pending?: boolean;
  /** Why the instance refused the last opening, when it did. */
  readonly refusal?: string;
}

/** What the screen of the browsers is drawn from. */
export interface BrowserScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** The applications a browser opens on, as the configuration in force declares them. */
  readonly applications: PolledState<readonly BrowsableApplication[]>;
  /** The browsers open. */
  readonly browsers: PolledState<readonly SharedBrowser[]>;
  /** The recordings kept. */
  readonly recordings: PolledState<readonly RecordingSummary[]>;
  readonly controls?: OpeningControls;
}

/**
 * The form that opens a browser on an application in one of its environments; what to do first when none has a user
 * interface. Beside a browser open, it opens another in its place, the one shown chosen.
 *
 * @param props - The applications, how a browser is opened, and the one shown, when one is.
 * @returns The form.
 */
export function Opening({
  applications,
  controls,
  shown,
}: {
  readonly applications: readonly BrowsableApplication[];
  readonly controls: OpeningControls | undefined;
  readonly shown?: { readonly application: string; readonly environment: string };
}): ReactNode {
  if (applications.length === 0)
    return (
      <EmptyState title={t("browser.open.none")} action={<a href={hrefTo(APPLICATIONS)}>{t("browser.open.applications")}</a>}>
        {t("browser.open.noneNote")}
      </EmptyState>
    );
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const [application = "", environment = ""] = (event.currentTarget.elements.namedItem("target") as RadioNodeList | HTMLInputElement).value.split(SEPARATOR);
    controls?.open(application, environment);
  };
  return (
    <DsCard title={t("browser.open.title")} description={t("browser.open.hint")}>
      <form className="browser-open" onSubmit={submit}>
        <fieldset className="browser-targets">
          <legend className="sr-only">{t("browser.open.target")}</legend>
          {applications.flatMap(({ id, name, environments }, rank) =>
            environments.map((environment, index) => (
              <label key={`${id}${SEPARATOR}${environment}`} className="browser-target">
                <input
                  type="radio"
                  name="target"
                  value={`${id}${SEPARATOR}${environment}`}
                  defaultChecked={shown === undefined ? rank === 0 && index === 0 : shown.application === id && shown.environment === environment}
                />
                <ApplicationMark id={id} size="sm" />
                <span className="browser-target-name">{name}</span>
                <span className="small muted">{environment}</span>
              </label>
            )),
          )}
        </fieldset>
        <button type="submit" className="btn primary" disabled={controls === undefined || controls.pending === true}>
          {controls?.pending === true ? t("browser.open.opening") : shown === undefined ? t("browser.open.submit") : t("browser.open.change")}
        </button>
      </form>
      {controls?.refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {controls.refusal}
        </p>
      )}
    </DsCard>
  );
}

/** The browsers open, each to resume. */
function Opened({ browsers }: { readonly browsers: readonly SharedBrowser[] }): ReactNode {
  return (
    <Card title={t("browser.opened.title")}>
      <ul className="browser-opened">
        {browsers.map(({ id, application, environment, page, openedAt, recording }) => (
          <li key={id}>
            <span>
              <strong>
                {application} · {environment}
              </strong>{" "}
              <span className="muted small">
                {page.title || page.url} — {t("browser.opened.since", { date: dateText(openedAt) })}
              </span>{" "}
              {recording !== undefined && <Status tone="ko">{t("browser.opened.recording")}</Status>}
            </span>
            <a className="btn sm" href={browserHref(id)}>
              {t("browser.opened.show")}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The recordings kept, the latest first, each with its steps and its trace. */
function Recordings({ recordings }: { readonly recordings: readonly RecordingSummary[] }): ReactNode {
  if (recordings.length === 0)
    return (
      <DsCard title={t("browser.recordings.title")} description={t("browser.recordings.hint")}>
        <p className="browser-none">
          <Icon name="record" size={16} />
          <span>{t("browser.recordings.none")}</span>
          <span className="small">{t("browser.recordings.noneNote")}</span>
        </p>
      </DsCard>
    );
  return (
    <Card title={t("browser.recordings.title")} hint={t("browser.recordings.hint")} className="tbl">
      <table>
        <thead>
          <tr>
            <th scope="col">{t("browser.recordings.columns.started")}</th>
            <th scope="col">{t("browser.recordings.columns.target")}</th>
            <th scope="col">{t("browser.recordings.columns.steps")}</th>
            <th scope="col">
              <span className="sr-only">{t("browser.recordings.columns.gestures")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {recordings.map(({ id, application, environment, startedAt, stepCount }) => (
            <tr key={id}>
              <td className="small">{dateText(startedAt)}</td>
              <td>
                {application} · {environment}
              </td>
              <td className="small muted">{t("browser.recordings.steps", { count: stepCount })}</td>
              <td className="browser-gestures">
                <a className="btn sm" href={recordingHref(id)}>
                  {t("browser.recordings.show")}
                </a>
                <a className="btn sm" href={recordingTraceSrc(id)} target="_blank" rel="noreferrer">
                  {t("browser.recordings.trace")}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/**
 * The screen of the browsers of the instance: what opens one on an application, those open, and the recordings kept.
 *
 * @param props - The name of the project, what the instance told, and how a browser is opened.
 * @returns The screen.
 */
export function BrowserScreen({ project, applications, browsers, recordings, controls }: BrowserScreenProps): ReactNode {
  const title = t("browser.title");
  const crumbs = [{ label: project }, { label: title }];
  const unread = applications.unread ?? browsers.unread ?? recordings.unread;
  if (applications.value === undefined || browsers.value === undefined || recordings.value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("browser.reading")}>
          <span role="status">{unread ?? t("browser.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  return (
    <Page crumbs={crumbs} title={title} hint={t("browser.lead")}>
      {unread !== undefined && (
        <p className="browser-refusal small" role="alert">
          {unread}
        </p>
      )}
      <div className="browser-home">
        <div className="browser-side">
          <Opening applications={applications.value} controls={controls} />
          <Recordings recordings={recordings.value} />
        </div>
        <div className="browser-stage">
          {browsers.value.length > 0 ? (
            <Opened browsers={browsers.value} />
          ) : (
            <EmptyState title={t("browser.closed.title")}>{t("browser.closed.note")}</EmptyState>
          )}
        </div>
      </div>
    </Page>
  );
}
