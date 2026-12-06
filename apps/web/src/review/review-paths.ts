import { hrefTo, type Route } from "../routing/route.ts";

/** The path of the screen of the review. */
export const REVIEW_PATH = "/review";

/** The views of the review: the new tests to review, the updates of tests proposed, and the tests set aside. */
export const REVIEW_VIEWS = ["new", "updates", "set_aside"] as const;

/** One of the views of the review. */
export type ReviewView = (typeof REVIEW_VIEWS)[number];

/** The tests a view lists by what the agents that reviewed them said: those with remarks, or those without. */
export const REMARK_FILTERS = ["with", "without"] as const;

/** One of the filters of the tests by their remarks. */
export type RemarkFilter = (typeof REMARK_FILTERS)[number];

/** Where the review stands, as its address keeps it: the view, the tests it is narrowed to by their remarks, and the test shown. */
export interface ReviewPlace {
  readonly view: ReviewView;
  readonly remarks?: RemarkFilter | undefined;
  readonly id?: string | undefined;
}

/**
 * Reads where the review stands from the address: the view of the new tests by default, every test whatever its
 * remarks, and the first test of the list.
 *
 * @param route - Where the console is.
 * @returns The view, the filter of the remarks and the test the address names.
 */
export function reviewPlaceOf(route: Route): ReviewPlace {
  const { view, remarks, id } = route.query;
  const filter = REMARK_FILTERS.find((known) => known === remarks);
  return {
    view: REVIEW_VIEWS.find((known) => known === view) ?? "new",
    ...(filter === undefined ? {} : { remarks: filter }),
    ...(id === undefined || id === "" ? {} : { id }),
  };
}

/**
 * The link to a place of the review.
 *
 * @param place - The view, the filter of the remarks and the test; the view of the new tests, every test and the first one when left out.
 * @returns The fragment to put in an `href`.
 */
export function reviewHref({ view, remarks, id }: ReviewPlace): string {
  return hrefTo(REVIEW_PATH, { ...(view === "new" ? {} : { view }), ...(remarks === undefined ? {} : { remarks }), ...(id === undefined ? {} : { id }) });
}
