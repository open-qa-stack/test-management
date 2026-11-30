import type { FormEventHandler, ReactNode } from "react";
import { SCHEDULE_DAYS, type CampaignOverview, type ScheduleList, type ScheduleOverview } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { executionHref } from "../executions/executions-paths.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import type { PlanningState } from "./campaigns-screen.tsx";

/** What a person does to a schedule from its row. */
export type ScheduleGesture = "pause" | "resume" | "remove";

/** What the section of the scheduled launches needs. */
export interface SchedulesSectionProps {
  readonly state: PolledState<ScheduleList>;
  /** The campaigns of the instance, which a schedule may launch: those not closed are offered. */
  readonly campaigns: readonly CampaignOverview[];
  /** The environments the configuration in force declares, which tests are launched against. */
  readonly environments: readonly string[];
  readonly planning: PlanningState;
  /** Makes the schedule the form describes. */
  readonly onPlan: FormEventHandler<HTMLFormElement>;
  /** Pauses, resumes or removes a schedule. */
  readonly onGesture: (id: string, gesture: ScheduleGesture) => void;
}

/** When a schedule runs, in words. */
function whenText({ timing }: ScheduleOverview): string {
  return timing.day === undefined
    ? t("schedules.everyDay", { time: timing.time })
    : t("schedules.onDay", { day: t(`schedules.days.${timing.day}`), time: timing.time });
}

/** What a schedule launches, in words. */
function whatText({ campaign, environment }: ScheduleOverview, campaigns: readonly CampaignOverview[]): string {
  if (campaign !== undefined) {
    const found = campaigns.find(({ id }) => id === campaign);
    return found === undefined ? t("schedules.unknownCampaign") : t("schedules.campaign", { name: found.name });
  }
  return environment === undefined ? t("schedules.allTests") : t("schedules.testsOn", { environment });
}

/** A schedule, with when it runs next, what came of it last, and what pauses, resumes or removes it. */
function ScheduleRow({
  schedule,
  campaigns,
  onGesture,
}: { readonly schedule: ScheduleOverview } & Pick<SchedulesSectionProps, "campaigns" | "onGesture">): ReactNode {
  const { id, name, active, next, last, lastExecution } = schedule;
  return (
    <div className="row schedule-row">
      <div className="grow">
        <b>{name}</b>
        <div className="small muted">{[whenText(schedule), whatText(schedule, campaigns)].join(" · ")}</div>
        <div className="small muted">{next === undefined ? t("schedules.paused") : t("schedules.next", { date: dateText(next) })}</div>
        {last?.refusal !== undefined && (
          <div className="small campaign-refusal">{t("schedules.refused", { date: dateText(last.at), refusal: last.refusal })}</div>
        )}
        {lastExecution !== undefined && (
          <a className="small" href={executionHref(lastExecution.id)}>
            {t("schedules.lastExecution", { count: lastExecution.failed, total: lastExecution.total })}
          </a>
        )}
      </div>
      <div className="schedule-row-actions">
        <button className="btn" type="button" onClick={() => onGesture(id, active ? "pause" : "resume")}>
          {active ? t("schedules.pause") : t("schedules.resume")}
        </button>
        <button className="btn" type="button" onClick={() => onGesture(id, "remove")}>
          {t("schedules.remove")}
        </button>
      </div>
    </div>
  );
}

/** The schedules, each in its row, or that there is none. */
function ScheduleRows({
  schedules,
  campaigns,
  onGesture,
}: { readonly schedules: readonly ScheduleOverview[] } & Pick<SchedulesSectionProps, "campaigns" | "onGesture">): ReactNode {
  if (schedules.length === 0) return <p className="small muted">{t("schedules.none")}</p>;
  return schedules.map((schedule) => <ScheduleRow key={schedule.id} schedule={schedule} campaigns={campaigns} onGesture={onGesture} />);
}

/** The form that schedules a launch: its name, its time, its day, and what it launches — every test against an environment, or a campaign. */
function ScheduleForm({
  campaigns,
  environments,
  planning,
  onPlan,
}: Pick<SchedulesSectionProps, "campaigns" | "environments" | "planning" | "onPlan">): ReactNode {
  return (
    <form className="schedule-plan" onSubmit={onPlan}>
      <h3 className="campaign-plan-title">{t("schedules.form.title")}</h3>
      <label className="campaign-field">
        <span>{t("schedules.form.name")}</span>
        <input name="name" required maxLength={200} placeholder={t("schedules.form.namePlaceholder")} />
      </label>
      <label className="campaign-field">
        <span>{t("schedules.form.time")}</span>
        <input name="time" type="time" required defaultValue="03:00" />
      </label>
      <label className="campaign-field">
        <span>{t("schedules.form.day")}</span>
        <select name="day" defaultValue="">
          <option value="">{t("schedules.form.everyDay")}</option>
          {SCHEDULE_DAYS.map((day) => (
            <option key={day} value={day}>
              {t(`schedules.days.${day}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="campaign-field">
        <span>{t("schedules.form.what")}</span>
        <select name="what" defaultValue="">
          <option value="">{t("schedules.allTests")}</option>
          {campaigns
            .filter(({ status }) => status !== "closed")
            .map(({ id, name }) => (
              <option key={id} value={id}>
                {t("schedules.campaign", { name })}
              </option>
            ))}
        </select>
      </label>
      <label className="campaign-field">
        <span>{t("schedules.form.environment")}</span>
        {environments.length === 0 ? (
          <input name="environment" />
        ) : (
          <select name="environment" defaultValue={environments[0]}>
            {environments.map((environment) => (
              <option key={environment} value={environment}>
                {environment}
              </option>
            ))}
          </select>
        )}
      </label>
      {planning.refusal !== undefined && (
        <p className="small campaign-refusal" role="alert">
          {planning.refusal}
        </p>
      )}
      <button className="btn primary" type="submit" disabled={planning.pending}>
        {planning.pending ? t("schedules.form.pending") : t("schedules.form.submit")}
      </button>
    </form>
  );
}

/** The scheduled launches of the project, the latest made first, with the form that schedules another. */
export function SchedulesSection(props: SchedulesSectionProps): ReactNode {
  const { state, campaigns, onGesture } = props;
  const list = state.value;
  return (
    <section className="card schedules" aria-labelledby="schedules-title">
      <h2 id="schedules-title" className="campaign-plan-title">
        {t("schedules.title")}
      </h2>
      <p className="small muted">{t("schedules.lead")}</p>
      {list === undefined ? (
        <p className="small muted" role="status">
          {state.unread ?? t("schedules.reading")}
        </p>
      ) : (
        <ScheduleRows schedules={list.items} campaigns={campaigns} onGesture={onGesture} />
      )}
      <ScheduleForm {...props} />
    </section>
  );
}
