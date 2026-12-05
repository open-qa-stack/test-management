import { stepMarkOf, type StepMark } from "@open-qa-stack/domain";
import type { Command } from "./command.ts";

/** What `oqas recordings` takes after it, for what it is asked. */
const USAGE =
  "oqas recordings takes nothing; show then a recording; trace then a recording and a file; mark then a recording, the number of a step and secret <VARIABLE>, varied or none; cut then a recording and the number of a step; block then a recording and the title of the block; or record then a test and an execution, the latest by default.";

/** The mark the words ask for: none to take it away; `undefined` for words that name no mark. */
function markOf([kind, variable, ...rest]: readonly string[]): StepMark | "none" | undefined {
  if (rest.length > 0 || (kind !== "secret" && variable !== undefined)) return undefined;
  return kind === "none" ? "none" : stepMarkOf({ kind, variable });
}

/**
 * What `oqas recordings` asks for, or why it is refused: the navigations recorded on a browser of the instance, one with
 * its steps, its trace written to a file, the value of one of its steps marked, one of its steps cut out, a block made
 * of it, or one kept from the run of a test; and nothing of a session.
 *
 * @param words - The words after the name of the command.
 * @param ofASession - Whether the options name a session.
 * @returns The command, or why it is refused.
 */
export function recordingsOf(words: readonly string[], ofASession: boolean): Command | string {
  if (ofASession) return "oqas recordings tells the navigations recorded in the console: it takes no --brief, --environment nor --follow.";
  const [action, id, file] = words;
  if (action === undefined) return { name: "recordings", action: "list" };
  if (action === "show" && words.length === 2) return { name: "recordings", action, id: id! };
  if (action === "trace" && words.length === 3) return { name: "recordings", action, id: id!, file: file! };
  if (action === "block" && words.length >= 3) return { name: "recordings", action, id: id!, title: words.slice(2).join(" ") };
  if (action === "record" && (words.length === 2 || words.length === 3))
    return { name: "recordings", action, path: id!, ...(file === undefined ? {} : { execution: file }) };
  const number = /^[1-9]\d{0,3}$/.test(file ?? "") ? Number(file) : undefined;
  if (action === "cut" && words.length === 3 && number !== undefined) return { name: "recordings", action, id: id!, number };
  const mark = markOf(words.slice(3));
  if (action === "mark" && id !== undefined && number !== undefined && mark !== undefined)
    return { name: "recordings", action, id, number, ...(mark === "none" ? {} : { mark }) };
  return USAGE;
}
