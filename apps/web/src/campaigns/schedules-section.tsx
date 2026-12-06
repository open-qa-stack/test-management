import { Button, Card, Field, Icon, IconButton, ListRow, RadioCard, Select, TextInput } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import { SCHEDULE_DAYS, type CampaignOverview, type ScheduleList, type ScheduleOverview } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { executionHref } from "../executions/executions-paths.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { SidePanel } from "../ui/side-panel.tsx";
import { CAMPAIGNS_PATH } from "./campaigns-paths.ts";
import type { PlanningState } from "./campaigns-screen.tsx";

/** The identifier of the form that schedules a launch, which the foot of its panel submits. */
const SCHEDULE_FORM = "schedule-plan";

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
  /** How many tests the repository holds, which a launch of every test runs; `undefined` until the instance said. */
  readonly tests?: number;
  /** Whether the panel that schedules a launch is open, as its address asks. */
  readonly formOpen?: boolean;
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

/** A schedule, with when it runs and what it launches, when it runs next, what came of it last, and what pauses, resumes or removes it. */
function ScheduleRow({
  schedule,
  campaigns,
  onGesture,
}: { readonly schedule: ScheduleOverview } & Pick<SchedulesSectionProps, "campaigns" | "onGesture">): ReactNode {
  const { id, name, active, next, last, lastExecution } = schedule;
  const facts = [whenText(schedule), whatText(schedule, campaigns), next === undefined ? t("schedules.paused") : t("schedules.next", { date: dateText(next) })];
  return (
    <ListRow
      flush
      leading={
        <span className="schedule-clock">
          <Icon name="clock" />
        </span>
      }
      title={name}
      description={
        <>
          {facts.join(" · ")}
          {last?.refusal !== undefined && (
            <span className="campaign-refusal"> · {t("schedules.refused", { date: dateText(last.at), refusal: last.refusal })}</span>
          )}
        </>
      }
      trailing={
        <>
          {lastExecution !== undefined && (
            <a className={lastExecution.failed > 0 ? "schedule-last oq-text-ko" : "schedule-last"} href={executionHref(lastExecution.id)}>
              {t("schedules.lastExecution", { count: lastExecution.failed, total: lastExecution.total })}
            </a>
          )}
          <Button size="sm" onClick={() => onGesture(id, active ? "pause" : "resume")}>
            {active ? t("schedules.pause") : t("schedules.resume")}
          </Button>
          <IconButton icon="close" label={t("schedules.remove")} onClick={() => onGesture(id, "remove")} />
        </>
      }
    />
  );
}

/** The schedules, each in its row, or that there is none. */
function ScheduleRows({
  schedules,
  campaigns,
  onGesture,
}: { readonly schedules: readonly ScheduleOverview[] } & Pick<SchedulesSectionProps, "campaigns" | "onGesture">): ReactNode {
  if (schedules.length === 0) return <p className="schedules-none">{t("schedules.none")}</p>;
  return schedules.map((schedule) => <ScheduleRow key={schedule.id} schedule={schedule} campaigns={campaigns} onGesture={onGesture} />);
}

/** The form that schedules a launch: its name, its time and its day, what it launches — every test, or a campaign —, and the environment of the tests. */
function ScheduleForm({
  campaigns,
  environments,
  planning,
  onPlan,
  tests,
}: Pick<SchedulesSectionProps, "campaigns" | "environments" | "planning" | "onPlan" | "tests">): ReactNode {
  return (
    <form id={SCHEDULE_FORM} className="schedule-plan" onSubmit={onPlan}>
      <Field label={t("schedules.form.name")}>
        {({ id }) => <TextInput id={id} name="name" required maxLength={200} placeholder={t("schedules.form.namePlaceholder")} />}
      </Field>
      <div className="schedule-when">
        <Field label={t("schedules.form.time")}>{({ id }) => <TextInput id={id} name="time" type="time" required defaultValue="03:00" />}</Field>
        <Field label={t("schedules.form.day")}>
          {({ id }) => (
            <Select
              id={id}
              name="day"
              defaultValue=""
              choices={[{ value: "", label: t("schedules.form.everyDay") }, ...SCHEDULE_DAYS.map((day) => ({ value: day, label: t(`schedules.days.${day}`) }))]}
            />
          )}
        </Field>
      </div>
      <fieldset className="schedule-what">
        <legend>{t("schedules.form.what")}</legend>
        <RadioCard
          name="what"
          value=""
          defaultChecked
          label={t("schedules.allTests")}
          {...(tests === undefined ? {} : { description: t("campaigns.steps.tests.count", { count: tests }) })}
        />
        {campaigns
          .filter(({ status }) => status !== "closed")
          .map(({ id, name, tests: chosen }) => (
            <RadioCard
              key={id}
              name="what"
              value={id}
              label={t("schedules.campaign", { name })}
              description={t("campaigns.chosen", { count: chosen.length })}
            />
          ))}
      </fieldset>
      <Field label={t("schedules.form.environment")}>
        {({ id }) =>
          environments.length === 0 ? (
            <TextInput id={id} name="environment" />
          ) : (
            <Select
              id={id}
              name="environment"
              defaultValue={environments[0]!}
              choices={environments.map((environment) => ({ value: environment, label: environment }))}
            />
          )
        }
      </Field>
      <p className="schedule-note">{t("schedules.form.when")}</p>
      {planning.refusal !== undefined && (
        <p className="small campaign-refusal" role="alert">
          {planning.refusal}
        </p>
      )}
    </form>
  );
}

/** The scheduled launches of the project, the latest made first, and the way to the panel that schedules another. */
export function SchedulesSection(props: SchedulesSectionProps): ReactNode {
  const { state, campaigns, onGesture, planning, formOpen = false } = props;
  const list = state.value;
  const close = hrefTo(CAMPAIGNS_PATH);
  return (
    <Card
      title={t("schedules.title")}
      description={t("schedules.lead")}
      actions={<Button href={hrefTo(CAMPAIGNS_PATH, { panel: "schedule" })}>{t("schedules.form.title")}</Button>}
    >
      {list === undefined ? (
        <p className="schedules-none" role="status">
          {state.unread ?? t("schedules.reading")}
        </p>
      ) : (
        <ScheduleRows schedules={list.items} campaigns={campaigns} onGesture={onGesture} />
      )}
      {formOpen && (
        <SidePanel
          id="schedules-plan"
          title={t("schedules.form.title")}
          close={close}
          footer={
            <>
              <Button href={close}>{t("schedules.form.cancel")}</Button>
              <Button variant="primary" type="submit" form={SCHEDULE_FORM} disabled={planning.pending}>
                {planning.pending ? t("schedules.form.pending") : t("schedules.form.submit")}
              </Button>
            </>
          }
        >
          <p className="campaign-panel-lead">{t("schedules.form.lead")}</p>
          <ScheduleForm {...props} />
        </SidePanel>
      )}
    </Card>
  );
}
