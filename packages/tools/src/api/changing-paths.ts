/** Most paths of values that changed told of one call: past them, the rest of the body is no more stable. */
export const MAX_CHANGING_PATHS = 20;

/**
 * The paths of the values that differ between two bodies of the same call: a date, a time, a generated identifier,
 * which a test never expects.
 *
 * @remarks
 * A path is written with dots from the root, an index as a number: `timestamp`, `items.0.updatedAt`. Where the two
 * bodies part in shape — an object for a list, a key one lacks — the path of that part is given whole.
 *
 * @param first - The body the call answered first, as JSON parsed.
 * @param second - The body the same call answered at once after.
 * @returns The paths, in the order of the first body, `MAX_CHANGING_PATHS` at most; none when both are the same.
 */
export function changingPaths(first: unknown, second: unknown): string[] {
  return compared(first, second, []).slice(0, MAX_CHANGING_PATHS);
}

/** The paths under one where two values differ. */
function compared(first: unknown, second: unknown, at: readonly string[]): string[] {
  const whole = [at.join(".")];
  if (Array.isArray(first) && Array.isArray(second))
    return first.length === second.length ? first.flatMap((item, index) => compared(item, second[index], [...at, String(index)])) : whole;
  if (isRecord(first) && isRecord(second)) {
    const keys = [...new Set([...Object.keys(first), ...Object.keys(second)])];
    return keys.flatMap((key) => (key in first && key in second ? compared(first[key], second[key], [...at, key]) : [[...at, key].join(".")]));
  }
  return Object.is(first, second) ? [] : whole;
}

/** Whether a value is an object of keys, neither null nor a list. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
