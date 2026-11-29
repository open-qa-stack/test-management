import { isRecord } from "../json.ts";

/**
 * Reads the version a client says it decided from, which a decision sends so that one made from a state another
 * replaced since is refused rather than applied.
 *
 * @param value - The body, which may hold `version`, a whole number from 0; a body without one decides from whatever
 * stands.
 * @returns The version; `undefined` when the body gives none; or why it is refused, in a sentence.
 */
export function readVersionOf(value: unknown): number | undefined | string {
  const version = isRecord(value) ? value["version"] : undefined;
  if (version === undefined) return undefined;
  return typeof version === "number" && Number.isInteger(version) && version >= 0 ? version : "The version a decision is made from is a whole number from 0.";
}
