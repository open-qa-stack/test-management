import { hrefTo, type Route } from "../routing/route.ts";

/** The address of the screen of the blocks. */
export const BLOCKS_PATH = "/blocks";

/** What the address keeps of the screen of the blocks: the application they are narrowed to, or the blocks to review, the words searched, and the block opened. */
export interface BlocksFilter {
  /** Whether the screen shows the blocks the tests to review create or change, in place of the catalogue. */
  readonly review?: boolean | undefined;
  /** The identifier of an application; every one when none is given. */
  readonly application?: string | undefined;
  /** The words the blocks are narrowed to; none when they are empty. */
  readonly search?: string | undefined;
  /** The block opened in the panel, by the path of its file and its name. */
  readonly opened?: { readonly path: string; readonly name: string } | undefined;
}

/**
 * The link to the screen of the blocks.
 *
 * @param filter - The blocks to review or the application, the words and the block opened; every block, none opened, when it names nothing.
 * @returns The fragment to put in an `href`.
 */
export function blocksHref({ review, application, search, opened }: BlocksFilter = {}): string {
  return hrefTo(BLOCKS_PATH, {
    ...(review === true ? { view: "review" } : {}),
    ...(application === undefined || application === "" ? {} : { app: application }),
    ...(search === undefined || search === "" ? {} : { q: search }),
    ...(opened === undefined ? {} : { file: opened.path, block: opened.name }),
  });
}

/**
 * What the address of the screen of the blocks keeps.
 *
 * @param route - Where the console is.
 * @returns The blocks to review or the application, the words searched and the block opened, as the address gives them.
 */
export function blocksFilterOf({ query }: Route): BlocksFilter {
  const { view, app, q, file, block } = query;
  return {
    review: view === "review" ? true : undefined,
    application: app,
    search: q,
    opened: file === undefined || block === undefined ? undefined : { path: file, name: block },
  };
}
