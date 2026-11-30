import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { Schedules } from "@open-qa-stack/engine";
import { SchedulePlanPipe } from "./schedule-plan.pipe.ts";
import type { Schedule, ScheduleList, SchedulePlan } from "@open-qa-stack/domain/sessions";

/** The operations on the schedules of the instance, said in HTTP: each route calls one operation, and holds no rule of its own. */
@Controller("schedules")
export class SchedulesController {
  readonly #schedules: Schedules;

  constructor(schedules: Schedules) {
    this.#schedules = schedules;
  }

  /** @returns Every schedule, the latest made first, as the items of a list which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  async list(): Promise<ScheduleList> {
    return { items: await this.#schedules.list() };
  }

  /** @returns The schedule made, active, answered with `201`. */
  @Post()
  plan(@Body(SchedulePlanPipe) plan: SchedulePlan): Promise<Schedule> {
    return this.#schedules.plan(plan);
  }

  /** @returns The schedule, paused. */
  @Post(":id/pause")
  @HttpCode(HttpStatus.OK)
  pause(@Param("id") id: string): Promise<Schedule> {
    return this.#schedules.pause(id);
  }

  /** @returns The schedule, active again. */
  @Post(":id/resumption")
  @HttpCode(HttpStatus.OK)
  resume(@Param("id") id: string): Promise<Schedule> {
    return this.#schedules.resume(id);
  }

  /** Removes the schedule, answered with `204`. */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("id") id: string): Promise<void> {
    return this.#schedules.remove(id);
  }
}
