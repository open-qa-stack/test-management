import { useState, type FormEvent, type ReactNode } from "react";
import type { CampaignOverview, ScheduleDay, SchedulePlan } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { hrefTo } from "../routing/route.ts";
import { CAMPAIGNS_PATH } from "./campaigns-paths.ts";
import type { PlanningState } from "./campaigns-screen.tsx";
import { SchedulesSection, type ScheduleGesture } from "./schedules-section.tsx";

/** What each gesture on a schedule asks of the instance. */
const GESTURES: Readonly<Record<ScheduleGesture, (id: string) => Promise<unknown>>> = {
  pause: (id) => api.pauseSchedule(id),
  resume: (id) => api.resumeSchedule(id),
  remove: (id) => api.removeSchedule(id),
};

/** The scheduled launches, read again at the pace of the console and after each gesture, with the form that schedules another. */
export function SchedulesPage({
  campaigns,
  environments,
  tests,
  formOpen = false,
}: {
  readonly campaigns: readonly CampaignOverview[];
  readonly environments: readonly string[];
  /** How many tests the repository holds; `undefined` until the instance said. */
  readonly tests?: number | undefined;
  /** Whether the panel that schedules a launch is open, as its address asks. */
  readonly formOpen?: boolean;
}): ReactNode {
  const [read, setRead] = useState(0);
  const state = usePolled(() => api.schedules(), `schedules-${read}`);
  const [planning, setPlanning] = useState<PlanningState>({ pending: false });
  const done = (): void => setRead((count) => count + 1);
  const onPlan = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = event.currentTarget;
    const field = (name: string): string => (form.elements.namedItem(name) as HTMLInputElement).value.trim();
    const day = field("day");
    const timing = { time: field("time"), ...(day === "" ? {} : { day: day as ScheduleDay }) };
    const environment = field("environment");
    const what = field("what");
    const plan: SchedulePlan =
      what === "" ? { name: field("name"), timing, ...(environment === "" ? {} : { environment }) } : { name: field("name"), timing, campaign: what };
    setPlanning({ pending: true });
    api.planSchedule(plan).then(
      () => {
        form.reset();
        setPlanning({ pending: false });
        done();
        // The launch is scheduled: the panel closes on the list that holds it.
        window.location.hash = hrefTo(CAMPAIGNS_PATH);
      },
      (error: ApiError) => setPlanning({ pending: false, refusal: error.message }),
    );
  };
  const onGesture = (id: string, gesture: ScheduleGesture): void => {
    void GESTURES[gesture](id).then(done, done);
  };
  return (
    <SchedulesSection
      state={state}
      campaigns={campaigns}
      environments={environments}
      planning={planning}
      onPlan={onPlan}
      onGesture={onGesture}
      formOpen={formOpen}
      {...(tests === undefined ? {} : { tests })}
    />
  );
}
