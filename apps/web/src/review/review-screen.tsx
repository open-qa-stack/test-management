import { Count, Filters, Kbd, ListRow, MetaLine, Tabs } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import type { ReviewedTest, ReviewQueue, TestProposal } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { t } from "../i18n/i18n.ts";
import { kindName, levelName } from "../i18n/vocabulary.ts";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { hrefTo, withPanel, type Route } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { ReviewCard, type ReviewGestures } from "./review-card.tsx";
import { ReviewSetAside } from "./review-set-aside.tsx";
import { ReviewCorrect } from "./review-correct.tsx";
import { REMARK_FILTERS, REVIEW_VIEWS, reviewHref, type RemarkFilter, type ReviewPlace, type ReviewView } from "./review-paths.ts";

/** The panel of the review that sets the test shown aside, as the address names it. */
export const SET_ASIDE_PANEL = "set-aside";

/** The panel of the review that asks for the correction of the test shown, as the address names it. */
export const CORRECT_PANEL = "correct";

/** What the person does of the test shown, which a static rendering of the screen has none of. */
export interface ReviewControls {
  readonly validate: () => void;
  readonly setAside: FormEventHandler<HTMLFormElement>;
  /** Asks for the correction of the test shown, from the form of its panel. */
  readonly correct: FormEventHandler<HTMLFormElement>;
  /** Puts the test shown, set aside, back in review. */
  readonly restore: () => void;
  /** Whether a decision is under way. */
  readonly pending: boolean;
  /** Why the instance refused the last decision, when it did. */
  readonly refusal?: string;
  /** What came of the last decision, once it was kept. */
  readonly told?: string;
}

/** What the screen of the review is drawn from. */
export interface ReviewScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** Where the console is, which names the panel open over the review. */
  readonly route: Route;
  /** Where the review stands, as the address keeps it. */
  readonly place: ReviewPlace;
  /** What the instance told of the queue of the review. */
  readonly queue: PolledState<ReviewQueue>;
  /** What it told of the test shown, once one is. */
  readonly proposal?: PolledState<TestProposal>;
  readonly controls?: ReviewControls;
}

/** The tests of a view, in the order of the queue. */
function inView(queue: ReviewQueue, view: ReviewView): readonly ReviewedTest[] {
  if (view === "updates") return queue.tests.filter((test) => test.status !== "set_aside" && test.update === true);
  // The tests in correction stay among the new ones, which they come back to.
  return queue.tests.filter((test) => (view === "new" ? test.status !== "set_aside" && test.update !== true : test.status === "set_aside"));
}

/** Whether a test is kept by a filter of the remarks: with some, or with none. */
const keeps = (test: ReviewedTest, remarks: RemarkFilter | undefined): boolean =>
  remarks === undefined || (remarks === "with" ? test.remarkCount > 0 : test.remarkCount === 0);

/**
 * The tests a place of the review lists: those of its view, narrowed by their remarks, grouped by their application in
 * the order the queue first names each.
 *
 * @param queue - The queue of the review.
 * @param place - Where the review stands.
 * @returns The tests, in the order the list shows them.
 */
export function listedTests(queue: ReviewQueue, place: ReviewPlace): readonly ReviewedTest[] {
  const kept = inView(queue, place.view).filter((test) => keeps(test, place.remarks));
  return [...new Set(kept.map((test) => test.application))].flatMap((application) => kept.filter((test) => test.application === application));
}

/**
 * The test a place of the review shows: the one its address names when the list holds it, or else the first of the list.
 *
 * @param tests - The tests the place lists.
 * @param place - Where the review stands.
 * @returns The test; none for an empty list.
 */
export function shownTest(tests: readonly ReviewedTest[], place: ReviewPlace): ReviewedTest | undefined {
  return tests.find((test) => test.id === place.id) ?? tests[0];
}

/** The views of the review, each with how many tests it holds, as the tabs under the head of the screen. */
function Views({ queue, place }: { readonly queue: ReviewQueue; readonly place: ReviewPlace }): ReactNode {
  const counts: Readonly<Record<ReviewView, number>> = {
    new: queue.counts.inReview - queue.counts.updates,
    updates: queue.counts.updates,
    set_aside: queue.counts.setAside,
  };
  return (
    <Tabs
      label={t("review.views")}
      items={REVIEW_VIEWS.map((view) => ({ label: t(`review.view.${view}`), count: counts[view], href: reviewHref({ view }), current: view === place.view }))}
    />
  );
}

/** The filters of a view by the remarks of its tests: every test, those with remarks, those without. */
function RemarkFilters({ queue, place }: { readonly queue: ReviewQueue; readonly place: ReviewPlace }): ReactNode {
  const tests = inView(queue, place.view);
  return (
    <Filters
      label={t("review.remarkFilter")}
      items={[undefined, ...REMARK_FILTERS].map((remarks) => ({
        label: t(`review.remarksFilter.${remarks ?? "all"}`),
        count: tests.filter((test) => keeps(test, remarks)).length,
        href: reviewHref({ view: place.view, remarks }),
        current: remarks === place.remarks,
      }))}
    />
  );
}

/** A test of the list, which shows it beside: its title, its level and its type, and how many remarks the agents made. */
function Row({ test, place, shown }: { readonly test: ReviewedTest; readonly place: ReviewPlace; readonly shown: boolean }): ReactNode {
  const followers = (test.blocks ?? []).reduce((sum, { tests }) => sum + tests, 0);
  const detail = [
    levelName(test.level),
    kindName(test.kind),
    ...(test.blocks === undefined ? [] : [`${t("review.block")} · ${t("review.blockTests", { count: followers })}`]),
    ...(test.status === "in_correction" ? [t("review.status.in_correction")] : []),
  ].join(" · ");
  return (
    <ListRow
      inset
      wrap
      chevron={false}
      current={shown}
      href={reviewHref({ ...place, id: test.id })}
      title={test.title}
      description={detail}
      trailing={
        <Count value={test.remarkCount} tone={test.remarkCount > 0 ? "primary" : "neutral"} label={t("review.remarkCount", { count: test.remarkCount })} />
      }
    />
  );
}

/** The tests of the list under the application they act on, the group of the test shown open, the others folded with how many they hold. */
function Groups({ tests, shown, place }: { readonly tests: readonly ReviewedTest[]; readonly shown: ReviewedTest; readonly place: ReviewPlace }): ReactNode {
  const applications = [...new Set(tests.map((test) => test.application))];
  return applications.map((application) => {
    const held = tests.filter((test) => test.application === application);
    return (
      <details key={application} className="review-group" {...(held.includes(shown) ? { open: true } : {})}>
        <summary className="review-group-head">
          <Icon name="chevron" />
          <ApplicationSwatch id={application} />
          <span className="review-group-count">{held.length}</span>
        </summary>
        {held.map((test) => (
          <Row key={test.id} test={test} place={place} shown={test === shown} />
        ))}
      </details>
    );
  });
}

/** The card of the test shown, once the instance told it, or why it cannot be read. */
function Shown({ proposal, gestures }: { readonly proposal: PolledState<TestProposal> | undefined; readonly gestures?: ReviewGestures }): ReactNode {
  if (proposal?.value !== undefined) return <ReviewCard proposal={proposal.value} {...(gestures === undefined ? {} : { gestures })} />;
  return (
    <p className="card review-card small muted" role="status">
      {proposal?.unread ?? t("review.reading")}
    </p>
  );
}

/** What a view says when it lists nothing: all reviewed, no update yet, nothing set aside, or nothing the filter of the remarks keeps. */
function Nothing({ place }: { readonly place: ReviewPlace }): ReactNode {
  if (place.remarks !== undefined)
    return (
      <EmptyState title={t("review.noMatch")} action={<a href={reviewHref({ view: place.view })}>{t("review.clearFilters")}</a>}>
        {t("review.noMatchNote")}
      </EmptyState>
    );
  if (place.view === "new")
    return (
      <EmptyState title={t("review.allReviewed")} action={<a href={hrefTo("/agent")}>{t("review.startSession")}</a>}>
        {t("review.allReviewedNote")}
      </EmptyState>
    );
  return <EmptyState title={t(`review.empty.${place.view}`)}>{t(`review.emptyNote.${place.view}`)}</EmptyState>;
}

/**
 * The screen of the review: how many tests the agents designed and how many remarks they made, the views as tabs, the
 * tests of a view by their application, narrowed by their remarks, and beside them the card of the one shown, which the
 * address names so that a person shares what they look at; a phone shows the list, then the test chosen. Nothing enters
 * the test repository without a decision of theirs.
 *
 * @param props - The name of the project, where the review stands, and what the instance told.
 * @returns The screen.
 */
export function ReviewScreen({ project, route, place, queue, proposal, controls }: ReviewScreenProps): ReactNode {
  const title = t("review.title");
  const crumbs = [{ label: project }, { label: title }];
  if (queue.value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("review.readingQueue")}>
          <span role="status">{queue.unread ?? t("review.readingQueueNote")}</span>
        </EmptyState>
      </Page>
    );
  const tests = listedTests(queue.value, place);
  const shown = shownTest(tests, place);
  const close = withPanel(route);
  const gestures: ReviewGestures | undefined =
    controls === undefined
      ? undefined
      : {
          validate: controls.validate,
          restore: controls.restore,
          setAside: withPanel(route, SET_ASIDE_PANEL),
          correct: withPanel(route, CORRECT_PANEL),
          pending: controls.pending,
          ...(controls.refusal === undefined ? {} : { refusal: controls.refusal }),
        };
  // A panel is for the test to review it names; one that is no longer is not opened.
  const reviewing = proposal?.value?.status === "in_review" ? proposal.value : undefined;
  const panel = route.query["panel"] === SET_ASIDE_PANEL ? reviewing : undefined;
  const correcting = route.query["panel"] === CORRECT_PANEL ? reviewing : undefined;
  const remarks = queue.value.tests.filter((test) => test.status !== "set_aside").reduce((sum, test) => sum + test.remarkCount, 0);
  const hint = (
    <MetaLine
      items={[
        t("review.designed", { count: queue.value.counts.inReview }),
        t("review.remarkCount", { count: remarks }),
        <span key="keys" className="review-keys">
          <Kbd>J</Kbd>
          <Kbd>K</Kbd> {t("review.keys")}
        </span>,
      ]}
    />
  );
  return (
    <Page crumbs={crumbs} title={title} hint={hint} tabs={<Views queue={queue.value} place={place} />}>
      {queue.unread !== undefined && (
        <p className="review-unread small" role="alert">
          {queue.unread}
        </p>
      )}
      {controls?.told !== undefined && (
        <p className="review-told small" role="status">
          {controls.told}
        </p>
      )}
      {shown === undefined ? (
        <div className="review-empty">
          <RemarkFilters queue={queue.value} place={place} />
          <Nothing place={place} />
        </div>
      ) : (
        <div className={place.id === undefined ? "review-layout rooted" : "review-layout"}>
          <nav className="review-list" aria-label={t(`review.view.${place.view}`)}>
            <RemarkFilters queue={queue.value} place={place} />
            <Groups tests={tests} shown={shown} place={place} />
          </nav>
          <div className="review-shown">
            <a className="review-back" href={reviewHref({ view: place.view, remarks: place.remarks })}>
              <Icon name="collapse" />
              {t("review.backToList", { count: tests.length })}
            </a>
            <Shown proposal={proposal} {...(gestures === undefined ? {} : { gestures })} />
          </div>
        </div>
      )}
      {panel !== undefined && (
        <ReviewSetAside
          proposal={panel}
          close={close}
          pending={controls?.pending ?? false}
          {...(controls === undefined ? {} : { onSubmit: controls.setAside })}
        />
      )}
      {correcting !== undefined && (
        <ReviewCorrect
          proposal={correcting}
          close={close}
          pending={controls?.pending ?? false}
          {...(controls === undefined ? {} : { onSubmit: controls.correct })}
        />
      )}
    </Page>
  );
}
