import { Card, OutcomeBar, Tag } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { sourceApplications, type ConfiguredApplication } from "@open-qa-stack/domain/sessions";
import type { ConfigurationState } from "../configuration/configuration-state.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { APPLICATIONS, applicationPath } from "./application-paths.ts";
import { ApplicationScreen, type ApplicationControls } from "./application-screen.tsx";
import { ApplicationMark } from "./application-mark.tsx";

/** How the tests of an application came out the last time each ran. */
export interface ApplicationOutcomes {
  readonly passed: number;
  readonly failed: number;
  readonly notRun: number;
}

/** What came of the tests of an application, in a line of words over a bar: how many passed out of all, and how many failed. */
function TestsLine({ outcomes }: { readonly outcomes: ApplicationOutcomes }): ReactNode {
  const { passed, failed, notRun } = outcomes;
  const total = passed + failed + notRun;
  return (
    <div className="app-card-tests">
      <span className="app-card-count">
        <b>{t("configuration.applications.passedOf", { passed, total })}</b>
        <span className="muted">{t("configuration.applications.passed", { count: total })}</span>
        {failed > 0 && <span className="app-card-failed">· {t("configuration.applications.failed", { count: failed })}</span>}
      </span>
      <OutcomeBar passed={passed} failed={failed} notRun={notRun} label={t("configuration.applications.outcomes", { passed, failed, notRun })} />
    </div>
  );
}

/**
 * An application of the configuration in force, as a card that leads to its page: its picture, with a light that tells
 * whether its tests pass, its name over its identifier beside what it exposes, what came of its tests, then what it
 * holds — its environments, its APIs, the sources that describe it, its test accounts.
 */
function ApplicationTile({
  application,
  rank,
  sources,
  outcomes,
}: {
  readonly application: ConfiguredApplication;
  readonly rank: number;
  readonly sources: number;
  readonly outcomes?: ApplicationOutcomes;
}): ReactNode {
  const { environments, authentication } = application;
  const apis = environments.reduce((count, environment) => count + (environment.apis?.length ?? 0), 0);
  const accounts = authentication.accounts?.length ?? 0;
  const facts = [
    ["environments", [String(environments.length), ...environments.map(({ name }) => name)].join(" · ")],
    ["apis", String(apis)],
    ["sources", String(sources)],
    ["accounts", accounts === 0 ? t("configuration.applications.facts.none") : String(accounts)],
  ] as const;
  const ran = outcomes !== undefined && outcomes.passed + outcomes.failed > 0;
  return (
    <Card href={hrefTo(applicationPath(application.id))}>
      <span className="app-card-head">
        <ApplicationMark id={application.id} size="lg" {...(ran ? { light: outcomes.failed > 0 ? "ko" : "ok" } : {})} />
        <span className="app-card-name">
          <b>{application.name === "" ? t("configuration.application.untitled", { rank: rank + 1 }) : application.name}</b>
          <span className="mono">{application.id}</span>
        </span>
        <Tag>{t(`configuration.application.types.${application.type}`)}</Tag>
      </span>
      {outcomes !== undefined && outcomes.passed + outcomes.failed + outcomes.notRun > 0 && <TestsLine outcomes={outcomes} />}
      <dl className="app-card-facts">
        {facts.map(([fact, value]) => (
          <div key={fact}>
            <dt>{t(`configuration.applications.facts.${fact}`)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** The applications of the configuration in force, each a tile that leads to its page, and the button that adds one. */
function ApplicationList({
  project,
  state,
  outcomes,
}: {
  readonly project: string;
  readonly state: ConfigurationState;
  readonly outcomes?: ReadonlyMap<string, ApplicationOutcomes>;
}): ReactNode {
  const title = t("configuration.applications.title");
  const crumbs = [{ label: project }, { label: title }];
  const revision = state.view?.revision;
  if (state.view === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("configuration.applications.reading")}>
          <span role="status">{state.unread ?? t("configuration.screen.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  if (revision === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState
          title={t("configuration.applications.none")}
          action={
            <a className="btn primary" href={hrefTo("/configuration")}>
              {t("configuration.applications.configure")}
            </a>
          }
        >
          {t("configuration.applications.noneNote")}
        </EmptyState>
      </Page>
    );
  const add = (
    <a className="btn primary" href={hrefTo(APPLICATIONS, { add: "application" })}>
      {t("configuration.applications.add")}
    </a>
  );
  return (
    <Page crumbs={crumbs} title={title} invite={add} hint={t("configuration.applications.lead")}>
      <div className="app-cards">
        {revision.document.applications.map((application, index) => (
          <ApplicationTile
            key={index}
            application={application}
            rank={index}
            {...(outcomes?.get(application.id) === undefined ? {} : { outcomes: outcomes.get(application.id)! })}
            sources={revision.document.knowledge.filter((source) => sourceApplications(source).includes(application.id)).length}
          />
        ))}
      </div>
    </Page>
  );
}

/**
 * The applications of the project: their list, with how their tests came out, and over it the sheet of one, or of the application the person adds.
 *
 * @param props - The project, the route, the draft of the configuration and what the person does to it.
 * @returns The screen of the route.
 */
export function ApplicationsScreen(props: {
  readonly project: string;
  readonly route: Route;
  readonly state: ConfigurationState;
  readonly controls: ApplicationControls;
  /** How the tests of each application came out, by its identifier, once the instance told them. */
  readonly outcomes?: ReadonlyMap<string, ApplicationOutcomes>;
}): ReactNode {
  const [, id] = props.route.path;
  const list = <ApplicationList project={props.project} state={props.state} {...(props.outcomes === undefined ? {} : { outcomes: props.outcomes })} />;
  if (id === undefined && props.route.query["add"] === undefined) return list;
  return (
    <>
      {list}
      <ApplicationScreen route={props.route} state={props.state} controls={props.controls} />
    </>
  );
}
