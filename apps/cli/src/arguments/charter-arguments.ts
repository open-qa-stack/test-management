import type { Command } from "./command.ts";

/**
 * What `oqas charter` asks for, or why it is refused: the rules of the test charter, which takes nothing, and nothing of a
 * session.
 *
 * @param words - The words after the name of the command.
 * @param ofASession - Whether the options name a session.
 * @returns The command, or why it is refused.
 */
export function charterOf(words: readonly string[], ofASession: boolean): Command | string {
  if (ofASession) return "oqas charter tells the rules of the test charter: it takes no --brief, --environment nor --follow.";
  if (words.length > 0) return "oqas charter takes nothing: change the charter under charter of oqas.json, or in the console.";
  return { name: "charter" };
}
