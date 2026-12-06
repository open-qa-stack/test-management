import { hrefTo, type Route } from "../routing/route.ts";

/** The parameter of the address that opens the palette, and the one that keeps its words. */
const PALETTE = "find";
const WORDS = "words";

/**
 * Tells whether the palette is open over the screen.
 *
 * @param route - Where the console is.
 * @returns Whether its address opens the palette.
 */
export function isPaletteOpen(route: Route): boolean {
  return route.query[PALETTE] !== undefined;
}

/**
 * The words the palette searches, as its address keeps them.
 *
 * @param route - Where the console is.
 * @returns The words; none while nothing is searched.
 */
export function paletteWords(route: Route): string {
  return route.query[WORDS] ?? "";
}

/**
 * Writes the link to the screen of a route with the palette open over it, on words, or closed.
 *
 * @param route - The route, whose other parameters are kept.
 * @param open - Whether the palette is open.
 * @param words - What it searches; nothing by default.
 * @returns The fragment to put in an `href`.
 */
export function withPalette(route: Route, open: boolean, words = ""): string {
  const { [PALETTE]: _open, [WORDS]: _words, ...query } = route.query;
  const kept = words.trim();
  return hrefTo(`/${route.path.join("/")}`, open ? { ...query, [PALETTE]: "open", ...(kept === "" ? {} : { [WORDS]: kept }) } : query);
}
