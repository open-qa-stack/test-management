import type { Command } from "./command.ts";

/**
 * What `oqas blocks` asks for, or why it is refused: the catalogue of the blocks of the test repository, or the journey
 * of a path, and nothing of a session.
 *
 * @param words - The words after the name of the command.
 * @param ofASession - Whether the options name a session.
 * @returns The command, or why it is refused.
 */
export function blocksOf(words: readonly string[], ofASession: boolean): Command | string {
  if (ofASession) return "oqas blocks tells the blocks of the test repository: it takes no --brief, --environment nor --follow.";
  if (words.length > 1) return "oqas blocks takes the path of a journey at most: alone, it lists every block of the test repository.";
  return words.length === 0 ? { name: "blocks" } : { name: "blocks", journey: words[0]! };
}
