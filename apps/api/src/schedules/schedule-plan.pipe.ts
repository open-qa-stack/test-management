import { Injectable, type PipeTransform } from "@nestjs/common";
import { schedulePlanOf } from "./schedule-plan.ts";
import type { SchedulePlan } from "@open-qa-stack/domain/sessions";

/** Validates the body of `POST /schedules` before the route runs: the route and the operation only see a plan that is valid. */
@Injectable()
export class SchedulePlanPipe implements PipeTransform<unknown, SchedulePlan> {
  /** @throws {@link SessionError} `invalid_request` naming the field at fault. */
  transform(body: unknown): SchedulePlan {
    return schedulePlanOf(body);
  }
}
