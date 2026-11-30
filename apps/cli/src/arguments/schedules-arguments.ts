import { SCHEDULE_DAYS } from "@open-qa-stack/domain";
import type { Command } from "./command.ts";

/** What `oqas schedules` does to one schedule, named after it. */
const ON_ONE = ["pause", "resume", "remove"] as const;

/** What `oqas schedules` takes, said when it is given something else. */
const USAGE =
  "oqas schedules takes nothing, add then a name, a time such as 03:12, a day of the week when it runs on one only and the tests to launch, or pause, resume or remove then a schedule.";

/** Where `--environment` and `--campaign` go. */
const ADD_ALONE = "--environment and --campaign say what a schedule launches: they go with oqas schedules add alone.";

/** What `oqas schedules` asks for, or why it is refused: the list, a schedule to make, or what it does to one. */
export function schedulesOf(
  words: readonly string[],
  options: { readonly environment: string | undefined; readonly campaign: string | undefined; readonly brief: string | undefined; readonly follow: boolean },
): Command | string {
  const [action, ...rest] = words;
  const { environment, campaign, brief, follow } = options;
  if (brief !== undefined || follow) return "oqas schedules acts on the schedules: it takes no --brief nor --follow.";
  if ((environment !== undefined || campaign !== undefined) && action !== "add") return ADD_ALONE;
  if (action === undefined) return { name: "schedules", action: "list" };
  const one = ON_ONE.find((known) => known === action);
  if (one !== undefined) return rest.length === 1 ? { name: "schedules", action: one, schedule: rest[0]! } : USAGE;
  const [name, time, ...more] = rest;
  if (action !== "add" || name === undefined || time === undefined) return USAGE;
  const day = SCHEDULE_DAYS.find((known) => known === more[0]);
  const paths = day === undefined ? more : more.slice(1);
  return {
    name: "schedules",
    action: "add",
    plan: {
      name,
      timing: { time, ...(day === undefined ? {} : { day }) },
      ...(campaign === undefined ? {} : { campaign }),
      ...(environment === undefined ? {} : { environment }),
      ...(paths.length === 0 ? {} : { paths }),
    },
  };
}
