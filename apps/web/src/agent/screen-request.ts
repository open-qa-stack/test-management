import { hrefTo, type Route } from "../routing/route.ts";

/** The parameter of the address of a session that opens the screen of its agents, and the value it takes. */
const SCREEN = "screen";
const SHOWN = "on";

/**
 * Tells whether an address opens the screen of the agents of its session.
 *
 * @param route - The route.
 * @returns Whether its `screen` asks for it.
 */
export function asksForScreen(route: Route): boolean {
  return route.query[SCREEN] === SHOWN;
}

/**
 * Writes the link that opens the screen of the agents of a session, or closes it.
 *
 * @param route - The route of the session.
 * @param shown - Whether the link opens it.
 * @returns The same address with its `screen`, or without it: the screen, with what else it keeps.
 */
export function screenHref(route: Route, shown: boolean): string {
  const { [SCREEN]: _shown, ...kept } = route.query;
  return hrefTo(`/${route.path.join("/")}`, shown ? { ...kept, [SCREEN]: SHOWN } : kept);
}
