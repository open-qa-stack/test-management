import { randomUUID } from "node:crypto";
import {
  nextOccurrence,
  schedulePlan,
  ScheduleRefusedError,
  UnknownScheduleError,
  type CampaignLaunchScope,
  type CampaignStorePort,
  type ConfigurationRevision,
  type ExecutionStorePort,
  type LaunchRequest,
  type Schedule,
  type ScheduleOverview,
  type SchedulePlan,
  type ScheduleStorePort,
  type TestLaunch,
} from "@open-qa-stack/domain";
import type { SessionsLogger } from "../sessions/sessions-logger.ts";

/** What the operations on schedules work with. */
export interface SchedulesHost {
  /** Where the schedules are kept. */
  readonly store: ScheduleStorePort;
  /** Where the executions they launched are kept. */
  readonly executions: ExecutionStorePort;
  /** Where the campaigns a schedule launches are kept. */
  readonly campaigns: Pick<CampaignStorePort, "get">;
  /** The configuration in force, which declares the environments; `undefined` while the instance has none. */
  readonly configuration: { inForce(): Promise<ConfigurationRevision | undefined> };
  /** What launches files of tests: the operations on sessions, whose turn a launch takes. */
  readonly launcher: { launch(request: LaunchRequest): Promise<TestLaunch> };
  /** What launches the tests of a campaign: the operations on campaigns. */
  readonly campaignLauncher: { launch(id: string, only?: CampaignLaunchScope, schedule?: string): Promise<TestLaunch> };
  /** Where what cannot be kept of an occurrence is told. */
  readonly logger: SessionsLogger;
  /** The clock; that of the machine by default. */
  readonly now?: () => Date;
}

/**
 * The operations on the schedules of the instance — make one, list them, pause one, resume it, remove it — and the
 * scheduler that launches their tests at each of their occurrences, in this process.
 *
 * @remarks
 * Once started, each active schedule waits for its next occurrence, in the time zone of the machine. At it, its tests
 * are launched as a person launches them, in the turn of the sessions: what refuses the launch — a session or a launch
 * that runs, a campaign closed — launches nothing, and is kept as the latest occurrence of the schedule, with why. An
 * occurrence that came while the instance was stopped, or the schedule paused, is not made up for.
 */
export class Schedules {
  readonly #host: SchedulesHost;
  /** The timer of the next occurrence of each active schedule, while the scheduler runs. */
  readonly #timers = new Map<string, NodeJS.Timeout>();
  #started = false;

  /** @param host - Where the schedules, their campaigns and their executions are kept, and what launches their tests. */
  constructor(host: SchedulesHost) {
    this.#host = host;
  }

  /** Starts the scheduler: each active schedule the instance keeps waits for its next occurrence. */
  async start(): Promise<void> {
    this.#started = true;
    for (const schedule of await this.#host.store.list()) if (schedule.active) this.#arm(schedule, this.#now());
  }

  /** Stops the scheduler: no schedule launches anything until it starts again. */
  stop(): void {
    this.#started = false;
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
  }

  /**
   * Makes a schedule, active.
   *
   * @param plan - Its name, when it runs, and what it launches.
   * @returns The schedule.
   * @throws `ScheduleRefusedError` when the plan is not complete, or names a campaign the instance does not keep or has
   * closed, or an environment the configuration does not declare.
   */
  async plan(plan: SchedulePlan): Promise<Schedule> {
    schedulePlan(plan);
    if (plan.campaign !== undefined) {
      const campaign = await this.#host.campaigns.get(plan.campaign);
      if (campaign === undefined) throw new ScheduleRefusedError(`The instance keeps no campaign ${plan.campaign}: choose one of those it keeps.`);
      if (campaign.status === "closed")
        throw new ScheduleRefusedError(`The campaign ${campaign.name} is closed: its results are fixed, and nothing launches it again.`);
    }
    if (plan.environment !== undefined) await this.#declared(plan.environment);
    const { name, timing, campaign, environment, paths = [] } = plan;
    const schedule: Schedule = {
      id: randomUUID(),
      name: name.trim(),
      timing,
      ...(campaign === undefined ? {} : { campaign }),
      ...(environment === undefined ? {} : { environment }),
      ...(paths.length === 0 ? {} : { paths: [...paths] }),
      active: true,
      createdAt: this.#now().toISOString(),
    };
    await this.#host.store.add(schedule);
    if (this.#started) this.#arm(schedule, this.#now());
    return schedule;
  }

  /** @returns Every schedule, the latest made first, with its next occurrence and the latest execution it launched. */
  async list(): Promise<ScheduleOverview[]> {
    const now = this.#now();
    return Promise.all(
      (await this.#host.store.list()).map(async (schedule) => {
        const [latest] = (await this.#host.executions.page({ limit: 1, schedule: schedule.id })).items;
        return {
          ...schedule,
          ...(schedule.active ? { next: nextOccurrence(schedule.timing, now).toISOString() } : {}),
          ...(latest === undefined
            ? {}
            : {
                lastExecution: {
                  id: latest.id,
                  ranAt: latest.ranAt,
                  failed: latest.results.filter(({ verdict }) => verdict === "failed").length,
                  total: latest.results.length,
                },
              }),
        };
      }),
    );
  }

  /**
   * Pauses a schedule: it launches nothing until it is resumed.
   *
   * @returns The schedule, paused.
   * @throws `UnknownScheduleError` when the instance keeps none under the identifier.
   */
  async pause(id: string): Promise<Schedule> {
    await this.#schedule(id);
    await this.#host.store.activate(id, false);
    this.#disarm(id);
    return this.#schedule(id);
  }

  /**
   * Resumes a schedule: it waits for its next occurrence, those that came while it was paused are not made up for.
   *
   * @returns The schedule, active.
   * @throws `UnknownScheduleError` when the instance keeps none under the identifier.
   */
  async resume(id: string): Promise<Schedule> {
    await this.#schedule(id);
    await this.#host.store.activate(id, true);
    const schedule = await this.#schedule(id);
    if (this.#started) this.#arm(schedule, this.#now());
    return schedule;
  }

  /**
   * Removes a schedule: the executions it launched stay, with its identifier.
   *
   * @throws `UnknownScheduleError` when the instance keeps none under the identifier.
   */
  async remove(id: string): Promise<void> {
    await this.#schedule(id);
    this.#disarm(id);
    await this.#host.store.remove(id);
  }

  /** Waits for the next occurrence of a schedule after a date, in place of the one it waited for. */
  #arm(schedule: Schedule, after: Date): void {
    this.#disarm(schedule.id);
    const at = nextOccurrence(schedule.timing, after);
    const timer = setTimeout(() => void this.#occur(schedule, at), at.getTime() - this.#now().getTime());
    // A schedule does not keep the process alive: the instance stops when it is asked to.
    timer.unref();
    this.#timers.set(schedule.id, timer);
  }

  #disarm(id: string): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
  }

  /** An occurrence of a schedule: its tests are launched, or why they were not is kept. */
  async #occur(schedule: Schedule, at: Date): Promise<void> {
    // The next occurrence waits before anything that may fail: a store that does not answer stops no schedule.
    this.#arm(schedule, at);
    const { store, launcher, campaignLauncher, logger } = this.#host;
    try {
      let refusal: string | undefined;
      try {
        if (schedule.campaign === undefined)
          await launcher.launch({
            paths: schedule.paths ?? [],
            schedule: schedule.id,
            ...(schedule.environment === undefined ? {} : { environment: schedule.environment }),
          });
        else await campaignLauncher.launch(schedule.campaign, undefined, schedule.id);
      } catch (error) {
        refusal = error instanceof Error ? error.message : String(error);
      }
      await store.occurred(schedule.id, { at: at.toISOString(), ...(refusal === undefined ? {} : { refusal }) });
    } catch (error) {
      logger.warn(
        `The occurrence of the schedule ${schedule.name} at ${at.toISOString()} is not kept: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Checks that the configuration in force declares an environment, when the instance has one. */
  async #declared(environment: string): Promise<void> {
    const revision = await this.#host.configuration.inForce();
    if (revision === undefined) return;
    const declared = [...new Set(revision.document.applications.flatMap(({ environments }) => environments.map(({ name }) => name)))];
    if (!declared.includes(environment))
      throw new ScheduleRefusedError(`The environment ${environment} is not declared: the configuration declares ${declared.join(", ")}.`);
  }

  /** The schedule of an identifier; `UnknownScheduleError` when there is none. */
  async #schedule(id: string): Promise<Schedule> {
    const schedule = await this.#host.store.get(id);
    if (schedule === undefined) throw new UnknownScheduleError(id);
    return schedule;
  }

  #now(): Date {
    return (this.#host.now ?? (() => new Date()))();
  }
}
