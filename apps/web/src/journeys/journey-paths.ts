import { hrefTo } from "../routing/route.ts";

/** The address of the screen of a journey, under that of the blocks it chains. */
export const JOURNEY_PATH = "/blocks/journey";

/**
 * The link to the screen of a journey.
 *
 * @param path - The path of the journey, relative to the root of the test repository.
 * @returns The fragment to put in an `href`.
 */
export function journeyHref(path: string): string {
  return hrefTo(JOURNEY_PATH, { path });
}
