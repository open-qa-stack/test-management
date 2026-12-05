import type { Application, ForbiddenArea } from "./types.ts";

/**
 * What the people of the project forbid the agents in an environment of an application.
 *
 * @param application - The application.
 * @param environment - The name of its environment.
 * @returns The areas that hold there, in the order the configuration gives them.
 */
export function forbiddenAreas(application: Application, environment: string): ForbiddenArea[] {
  return (application.forbidden ?? []).filter((area) => area.environment === undefined || area.environment === environment);
}

/**
 * Tells whether an area covers the pages of a path.
 *
 * @param area - The area.
 * @param path - The path of the page, from the root of the user interface, without its query.
 * @returns Whether its pattern takes the path whole, `*` standing for any characters; true when it names no page.
 */
export function coversPage(area: ForbiddenArea, path: string): boolean {
  if (area.page === undefined) return true;
  const pattern = area.page
    .split("*")
    .map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`))
    .join(".*");
  return new RegExp(`^${pattern}$`).test(path);
}

/**
 * The area that forbids a whole page.
 *
 * @param areas - The areas that hold.
 * @param path - The path of the page.
 * @returns The first that covers it and names no element; none when the page is open to the agents.
 */
export function forbiddenPage(areas: readonly ForbiddenArea[], path: string): ForbiddenArea | undefined {
  return areas.find((area) => area.element === undefined && coversPage(area, path));
}

/**
 * The areas that forbid an element or a zone on a page.
 *
 * @param areas - The areas that hold.
 * @param path - The path of the page.
 * @returns Those that name an element and cover the page, in their order.
 */
export function forbiddenElements(areas: readonly ForbiddenArea[], path: string): (ForbiddenArea & Required<Pick<ForbiddenArea, "element">>)[] {
  return areas.filter((area): area is ForbiddenArea & Required<Pick<ForbiddenArea, "element">> => area.element !== undefined && coversPage(area, path));
}
