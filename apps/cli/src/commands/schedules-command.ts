import { ExitCode, type ExitCodeValue, type Schedule } from "@open-qa-stack/domain";
import type { Command } from "../arguments/command.ts";
import { overviewLines, scheduleLine } from "../output/schedule-lines.ts";
import type { Asked } from "./asked.ts";
import type { Operations } from "./operations.ts";
import { linesOr, print } from "./print.ts";

/**
 * `oqas schedules`: lists the schedules; makes one, pauses one, resumes it or removes it. The tests of a schedule are
 * launched by the process that hosts the instance — `oqas --ui` — at each of its occurrences.
 */
export async function scheduled(
  { schedules }: Pick<Operations, "schedules">,
  command: Extract<Command, { name: "schedules" }>,
  printing: Pick<Asked<"schedules">, "options" | "io">,
): Promise<ExitCodeValue> {
  const told = (schedule: Schedule): ExitCodeValue => {
    print(printing, scheduleLine(schedule), schedule);
    return ExitCode.passed;
  };
  switch (command.action) {
    case "list": {
      const items = await schedules.list();
      print(printing, linesOr(items.flatMap(overviewLines), "The instance keeps no schedule."), { items });
      return ExitCode.passed;
    }
    case "add":
      return told(await schedules.plan(command.plan));
    case "pause":
      return told(await schedules.pause(command.schedule));
    case "resume":
      return told(await schedules.resume(command.schedule));
    case "remove":
      await schedules.remove(command.schedule);
      print(printing, `The schedule ${command.schedule} is removed: the executions it launched stay.`, { removed: command.schedule });
      return ExitCode.passed;
  }
}
