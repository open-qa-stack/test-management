import type { FormEvent, ReactNode } from "react";
import type { Session, Speaker } from "@open-qa-stack/domain/sessions";
import { dateText, durationText } from "../i18n/formats.ts";
import { statusCount } from "../i18n/vocabulary.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon, type IconName, ListRow, OutcomeBadge, Status } from "@open-qa-stack/ui";
import { Page } from "../ui/page.tsx";
import { testsHref } from "../tests/tests-screen.tsx";
import type { Opening } from "./console-state.ts";
import type { ScopeChoices } from "./scope-choices.ts";
import { RequestForm } from "./request-form.tsx";
import { SpeakerMark } from "./speaker-mark.tsx";
import { withStop } from "./stop-request.ts";
import { scopeText, stateOf, waitText } from "./session-facts.ts";

/** What the entry of the agent needs. */
export interface AgentHomeScreenProps {
  /** The name of the project, which opens the breadcrumb. */
  readonly project: string;
  /** The sessions of the project, the latest first; `undefined` before the API listed them. */
  readonly sessions?: readonly Session[];
  /** Why the API could not list the sessions, when it answered so and none is listed yet. */
  readonly unlisted?: string;
  /** Where the opening of a session is. */
  readonly opening: Opening;
  /** The request the address already writes; none by default. */
  readonly request?: string;
  /** Opens the session the form asks for. */
  readonly onOpen?: (event: FormEvent<HTMLFormElement>) => void;
  /** What a session may be kept to; none until the configuration was read. */
  readonly choices?: ScopeChoices;
  /** What the project holds to start from, once the instance told it. */
  readonly existing?: Existing;
  /** Whether every session is listed, rather than the most recent ones. */
  readonly all?: boolean;
}

/** What the project holds to start a session from: the tests that failed last, those to review, the domains of the cartography. */
export interface Existing {
  readonly failing: number;
  readonly toReview: number;
  readonly domains: number;
}

/**
 * What the agents can be asked from where the testing stands: the tests that failed last, the tests the agents wrote
 * that wait for a decision, and the domains the cartography found; each that holds nothing is left out.
 */
function StartFrom({ existing }: { readonly existing: Existing }): ReactNode {
  const ways = [
    { count: existing.failing, key: "failing", icon: "play", href: testsHref({ outcome: "failed" }) },
    { count: existing.toReview, key: "review", icon: "review", href: hrefTo("/review") },
    { count: existing.domains, key: "domains", icon: "discovery", href: hrefTo("/discovery") },
  ] as const satisfies readonly { readonly count: number; readonly key: string; readonly icon: IconName; readonly href: string }[];
  const shown = ways.filter(({ count }) => count > 0);
  if (shown.length === 0) return null;
  return (
    <section className="agent-home-start" aria-labelledby="agent-home-start">
      <h2 id="agent-home-start" className="agent-home-heading">
        {t("home.startFrom")}
      </h2>
      <div className="agent-home-ways">
        {shown.map(({ count, key, icon, href }) => (
          <a key={key} className="agent-home-way" href={href}>
            <span className="agent-home-way-icon">
              <Icon name={icon} />
            </span>
            <span className="agent-home-way-text">
              <b>{t(`home.ways.${key}.title`, { count })}</b>
              <span className="small muted">{t(`home.ways.${key}.note`, { count })}</span>
            </span>
            <Icon name="arrow-right" />
          </a>
        ))}
      </div>
    </section>
  );
}

/**
 * A session of the list: what was asked, when, what it waits for or how it went, and the link to its thread; beside
 * a session that runs, the way to stop it, which opens the confirmation on its screen.
 */
function SessionRow({ session }: { readonly session: Session }): ReactNode {
  const state = stateOf(session);
  const live = session.state === "running";
  const tests = session.result?.tests ?? [];
  const failed = tests.filter((test) => test.verdict === "failed").length;
  const facts = [
    dateText(session.openedAt),
    session.environment,
    scopeText(session),
    waitText(session),
    session.result === undefined ? undefined : durationText(session.result.durationMs),
    tests.length === 0 ? undefined : t("home.designed", { count: tests.length }),
  ].filter((fact) => fact !== undefined);
  const request = session.purpose === "map" ? t("home.mapping") : (session.request ?? t(live ? "home.running" : "home.unasked"));
  const outcome = failed > 0 ? <OutcomeBadge outcome="failed">{statusCount("failed", failed)}</OutcomeBadge> : <Status tone={state.tone}>{state.label}</Status>;
  const path = ["agent", "sessions", session.id];
  const row = (
    <ListRow
      flush
      chevron={false}
      leading={<SpeakerMark speaker={speakerOf(session)} active={live} />}
      title={request}
      description={facts.join(" · ")}
      trailing={outcome}
      href={hrefTo(`/${path.join("/")}`)}
    />
  );
  if (!live) return row;
  return (
    <div className="agent-home-session-live">
      {row}
      <a className="btn sm danger" href={withStop({ path, query: {} })} aria-label={t("home.stopLabel", { request })}>
        <Icon name="stop" /> {t("home.stop")}
      </a>
    </div>
  );
}

/**
 * Says which agent a session is pictured by: the cartographer of a mapping, the writer of a session that designed
 * tests, the receptionist of one that only answered.
 *
 * @param session - The session.
 * @returns The agent.
 */
function speakerOf(session: Session): Speaker {
  if (session.purpose === "map") return "cartographer";
  return (session.result?.tests.length ?? 0) > 0 ? "writer" : "receptionist";
}

/** How many sessions the entry shows before the link to all of them. */
const RECENT = 5;

export function AgentHomeScreen({ project, sessions, unlisted, opening, request, onOpen, choices, existing, all = false }: AgentHomeScreenProps): ReactNode {
  const live = sessions?.filter(({ state }) => state === "running") ?? [];
  const shown = all ? sessions : sessions?.slice(0, RECENT);
  const history = (
    <a className="btn" href={hrefTo("/agent", { sessions: "all" })}>
      {t("home.history")}
    </a>
  );
  return (
    <Page crumbs={[{ label: project }, { label: t("console.titles.entry") }]} title={t("console.titles.entry")} actions={history}>
      <div className="agent-home">
        <div className="agent-home-head">
          <h2 className="agent-home-title">{t("home.title")}</h2>
          <p className="agent-home-lead">{t("home.lead")}</p>
        </div>
        <RequestForm opening={opening} {...(request === undefined ? {} : { request })} onOpen={onOpen} {...(choices === undefined ? {} : { choices })} />
        {existing !== undefined && <StartFrom existing={existing} />}
        <section className="agent-home-sessions" aria-labelledby="agent-home-sessions">
          <div className="agent-home-sessions-head">
            <h2 id="agent-home-sessions" className="agent-home-heading">
              {t("home.sessions")}
              {live.length > 0 && <span className="agent-home-live"> · {t("home.live", { count: live.length })}</span>}
            </h2>
            {!all && sessions !== undefined && sessions.length > RECENT && (
              <a className="agent-home-all" href={hrefTo("/agent", { sessions: "all" })}>
                {t("home.all", { count: sessions.length })}
              </a>
            )}
          </div>
          {sessions === undefined && (
            <div className="card row small muted" role="status">
              {unlisted ?? t("home.reading")}
            </div>
          )}
          {sessions?.length === 0 && (
            <div className="card">
              <EmptyState title={t("home.emptyTitle")}>{t("home.emptyBody")}</EmptyState>
            </div>
          )}
          {shown !== undefined && shown.length > 0 && (
            <div className="agent-home-session-list">
              {shown.map((session) => (
                <SessionRow key={session.id} session={session} />
              ))}
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
