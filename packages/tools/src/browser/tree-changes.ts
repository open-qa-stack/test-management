/** The most lines of each side of the changes of a tree given: past them, how many more. */
export const MAX_TREE_CHANGES = 60;

/** What an accessibility tree lost and gained between two readings, a line of the tree each. */
export interface TreeChanges {
  /** The lines of the earlier reading the later one no longer has, in their order. */
  readonly removed: readonly string[];
  /** The lines of the later reading the earlier one did not have, in their order. */
  readonly added: readonly string[];
}

/**
 * Tells what an accessibility tree lost and gained between two readings, as Playwright's `ariaSnapshot` writes them.
 *
 * @remarks
 * Lines are compared without their indentation, so that an element that only moved deeper is no change; a line the two
 * readings hold several times counts as many times as it appears. Past `MAX_TREE_CHANGES` lines a side, the last line
 * says how many more there are.
 *
 * @param before - The earlier reading.
 * @param after - The later reading.
 * @returns The lines removed and the lines added.
 */
export function treeChanges(before: string, after: string): TreeChanges {
  return { removed: missing(lines(before), lines(after)), added: missing(lines(after), lines(before)) };
}

function lines(tree: string): string[] {
  return tree
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** The lines of `from` that `other` does not hold as many times, cut to `MAX_TREE_CHANGES`. */
function missing(from: readonly string[], other: readonly string[]): string[] {
  const left = new Map<string, number>();
  for (const line of other) left.set(line, (left.get(line) ?? 0) + 1);
  const found = from.filter((line) => {
    const count = left.get(line) ?? 0;
    left.set(line, count - 1);
    return count <= 0;
  });
  return found.length <= MAX_TREE_CHANGES ? found : [...found.slice(0, MAX_TREE_CHANGES), `… and ${found.length - MAX_TREE_CHANGES} more lines`];
}
