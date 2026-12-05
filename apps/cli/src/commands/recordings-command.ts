import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ExitCode, type ExitCodeValue } from "@open-qa-stack/domain";
import type { Command } from "../arguments/command.ts";
import { recordingLine, recordingLines } from "../output/recording-lines.ts";
import type { Asked } from "./asked.ts";
import type { Operations } from "./operations.ts";
import { linesOr, print } from "./print.ts";

/**
 * `oqas recordings`: lists the navigations a person recorded on a browser of the instance; with show, tells one with
 * the code of its steps; with trace, writes its Playwright trace to a file; with mark, marks the value of one of its
 * steps; with cut, cuts one of its steps out; with block, makes a block of it in the test repository; with record, keeps
 * as one what the run of a test did, a tab for each application, from the trace of an execution.
 */
export async function recorded(
  { browsers, recordingBlocks, readings }: Pick<Operations, "browsers" | "recordingBlocks" | "readings">,
  command: Extract<Command, { name: "recordings" }>,
  printing: Pick<Asked<"recordings">, "options" | "io">,
): Promise<ExitCodeValue> {
  switch (command.action) {
    case "list": {
      const list = await browsers.recordings();
      print(printing, linesOr(list.map(recordingLine), "No navigation was recorded yet: record one from the screen of the console."), list);
      return ExitCode.passed;
    }
    case "show": {
      const recording = await browsers.recording(command.id);
      print(printing, recordingLines(recording).join("\n"), recording);
      return ExitCode.passed;
    }
    case "trace": {
      const file = resolve(printing.io.cwd, command.file);
      await writeFile(file, await browsers.trace(command.id));
      print(printing, `The trace of the recording ${command.id} is written to ${file}: npx playwright show-trace opens it.`, { id: command.id, file });
      return ExitCode.passed;
    }
    case "mark":
    case "cut":
    case "record": {
      const recording = await (command.action === "mark"
        ? browsers.markStep(command.id, command.number, command.mark)
        : command.action === "cut"
          ? browsers.cutStep(command.id, command.number)
          : readings.trace(command.path, command.execution).then((trace) => browsers.recordRun(trace)));
      print(printing, recordingLines(recording).join("\n"), recording);
      return ExitCode.passed;
    }
    case "block": {
      const block = await recordingBlocks.make(command.id, command.title);
      print(printing, `The block ${block.name}, "${block.title}", is written to ${block.path} and committed: ${block.signature}`, block);
      return ExitCode.passed;
    }
  }
}
