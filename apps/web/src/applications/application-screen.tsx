import type { MouseEventHandler, ReactNode } from "react";
import { t } from "../i18n/i18n.ts";
import { hrefTo, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { applicationTitle } from "../configuration/application-card.tsx";
import type { ConfigurationControls } from "../configuration/configuration-screen.tsx";
import type { ConfigurationState } from "../configuration/configuration-state.ts";
import { DraftForm } from "../configuration/draft-form.tsx";
import { rankIn } from "../configuration/use-item-pages.ts";
import { APPLICATIONS, applicationPath, applicationsOf } from "./application-paths.ts";
import { ApplicationMark } from "./application-mark.tsx";
import { ApplicationSheet } from "./application-sheet.tsx";

/** What the person does on the page of an application. */
export interface ApplicationControls {
  /** What the person does to the draft of the configuration, which holds the applications. */
  readonly edit: ConfigurationControls;
  /** Removes the application the button names by its rank from the configuration, once the person confirmed it. */
  readonly drop: MouseEventHandler<HTMLButtonElement>;
}

/** What the sheet of an application is drawn from. */
export interface ApplicationScreenProps {
  /** Where the console is: an application, the confirmation of its removal asked, or the application being added. */
  readonly route: Route;
  /** The draft of the configuration. */
  readonly state: ConfigurationState;
  readonly controls: ApplicationControls;
}

/** The confirmation of the removal of an application the person asked for, with the ways out. */
function DropConfirmation({
  id,
  name,
  rank,
  state,
  controls,
}: {
  readonly id: string;
  readonly name: string;
  readonly rank: number;
  readonly state: ConfigurationState;
  readonly controls: ApplicationControls;
}): ReactNode {
  return (
    <section className="config-note warn knowledge-confirm" aria-labelledby="application-drop-title">
      <b id="application-drop-title">{t("configuration.applications.dropTitle", { name })}</b>
      <span>{t("configuration.applications.dropNote")}</span>
      <div className="config-actions">
        <a className="btn" href={hrefTo(applicationPath(id))}>
          {t("configuration.applications.cancel")}
        </a>
        <button type="button" className="btn danger" data-rank={rank} onClick={controls.drop} disabled={state.saving}>
          {t("configuration.applications.confirmDrop")}
        </button>
      </div>
    </section>
  );
}

/** The identifier of the title of the sheet, which names it. */
const SHEET_TITLE = "application-sheet-title";

/**
 * An application of the configuration in a sheet over the list: what it is, then its test accounts and its
 * environments, each changed in a panel over the sheet; the person saves it alone, as a revision of its own, or
 * removes it once they confirmed it; or the application they add, saved alone the same way.
 *
 * @param props - The project, the route, the draft and what the person does to it.
 * @returns The sheet.
 */
export function ApplicationScreen({ route, state, controls }: ApplicationScreenProps): ReactNode {
  const [, id] = route.path;
  const close = hrefTo(APPLICATIONS);
  const hint = t("configuration.applications.sheetHint");
  const { draft, view } = state;
  const back = <a href={close}>{t("configuration.applications.back")}</a>;
  if (draft === undefined || view?.revision === undefined)
    return (
      <SidePanel id={SHEET_TITLE} title={id ?? t("configuration.applications.new")} hint={hint} close={close}>
        <EmptyState title={t("configuration.applications.reading")} action={back}>
          <span role="status">{state.unread ?? t("configuration.screen.readingNote")}</span>
        </EmptyState>
      </SidePanel>
    );
  if (id === undefined) {
    // The application being added is the last of the draft, once the page added it.
    const rank = view.revision.document.applications.length;
    const application = draft.applications[rank];
    return (
      <SidePanel id={SHEET_TITLE} className="form-sheet application-sheet" title={t("configuration.applications.new")} hint={hint} close={close}>
        {application !== undefined && (
          <DraftForm state={state} controls={controls.edit}>
            <ApplicationSheet application={application} rank={rank} route={route} state={state} controls={controls.edit} />
          </DraftForm>
        )}
      </SidePanel>
    );
  }
  const rank = rankIn(view, applicationsOf, id);
  if (rank === undefined)
    return (
      <SidePanel id={SHEET_TITLE} title={id} hint={hint} close={close}>
        <EmptyState title={t("configuration.applications.unknown")} action={back}>
          <span role="status">{t("configuration.applications.unknownNote")}</span>
        </EmptyState>
      </SidePanel>
    );
  const application = draft.applications[rank]!;
  const name = applicationTitle(view.revision.document.applications[rank]!, rank);
  return (
    <SidePanel id={SHEET_TITLE} className="form-sheet application-sheet" title={name} hint={hint} close={close}>
      <div className="application-sheet-head">
        <ApplicationMark id={application.id} />
        <span>
          <b>{name}</b>
          <span className="small muted">{t(`configuration.application.types.${application.type}`)}</span>
        </span>
      </div>
      {route.query["drop"] !== undefined && <DropConfirmation id={id} name={name} rank={rank} state={state} controls={controls} />}
      <DraftForm state={state} controls={controls.edit}>
        <ApplicationSheet application={application} rank={rank} route={route} state={state} controls={controls.edit} />
      </DraftForm>
      {route.query["drop"] === undefined && (
        <a className="btn ghost application-drop" href={hrefTo(applicationPath(id), { drop: "application" })}>
          {t("configuration.applications.drop")}
        </a>
      )}
    </SidePanel>
  );
}
