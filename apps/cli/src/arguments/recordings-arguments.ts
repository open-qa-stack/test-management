import type { Command } from "./command.ts";

/** What `oqas recordings` takes after it, for what it is asked. */
const USAGE = "oqas recordings takes nothing; show then a recording; or trace then a recording and a file.";

/**
 * What `oqas recordings` asks for, or why it is refused: the navigations recorded on a browser of the instance, one with
 * its steps, or its trace written to a file; and nothing of a session.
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
  return USAGE;
}
