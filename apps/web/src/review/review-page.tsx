import { useEffect, useState, type ReactNode } from "react";
import { reviewCorrectionOf, reviewDecisionOf, type DecidedTest, type ReviewDecision, type TestProposal } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import type { PolledState } from "../api/polled-state.ts";
import { usePolled } from "../api/use-polled.ts";
import { t } from "../i18n/i18n.ts";
import { hearShortcuts } from "../ui/shortcuts.ts";
import { reviewHref, reviewPlaceOf } from "./review-paths.ts";
import { hrefTo, withPanel, type Route } from "../routing/route.ts";
import { CORRECT_PANEL, listedTests, ReviewScreen, SET_ASIDE_PANEL, shownTest, type ReviewControls } from "./review-screen.tsx";

/** Where a decision stands: under way, refused with why, or kept with what came of it. */
interface Deciding {
  readonly pending: boolean;
  readonly refusal?: string;
  readonly told?: string;
}

/** What is told of a decision kept. */
function toldOf({ entered }: DecidedTest): string {
  if (entered === undefined) return t("review.told.setAside");
  return t(entered.committed ? "review.told.committed" : "review.told.unchanged", { branch: entered.branch });
}

/**
 * The screen of the review in a browser: it keeps the queue and the test shown in step with the instance, moves to the
 * next test with J and to the one before with K, as the address keeps it, validates the test shown with V, sets it
 * aside from its panel, asks for its correction from another — C opens it —, which the session that wrote it makes, and
 * puts one set aside back in review, each from the version shown. Once a decision is kept, the queue is read again and the
 * next test shown.
 *
 * @param props - The name of the project, and where the console is.
 * @returns The screen.
 */
export function ReviewPage({ project, route }: { readonly project: string; readonly route: Route }): ReactNode {
  const place = reviewPlaceOf(route);
  const [decided, setDecided] = useState(0);
  const [deciding, setDeciding] = useState<Deciding>({ pending: false });
  const queue = usePolled(() => api.reviews(), `reviews:${decided}`);
  const tests = queue.value === undefined ? [] : listedTests(queue.value, place);
  const shown = shownTest(tests, place);
  const read = usePolled<TestProposal | undefined>(
    () => (shown === undefined ? Promise.resolve(undefined) : api.proposal(shown.id)),
    `${shown?.id ?? ""}:${decided}`,
  );
  // The answer about the test shown before is not shown on the card of another; why the instance could not read this one is.
  const proposal: PolledState<TestProposal> =
    read.value !== undefined && read.value.id === shown?.id ? { value: read.value } : read.unread === undefined ? {} : { unread: read.unread };
  // A decision made from a version another replaced is not made again: the queue and the test are read again, and shown as they stand.
  const refused = (error: ApiError): void => {
    setDeciding({ pending: false, refusal: error.message });
    if (error.code === "stale_version") setDecided((count) => count + 1);
  };
  const decide = (decision: ReviewDecision | "restore"): void => {
    if (shown === undefined) return;
    setDeciding({ pending: true });
    const kept =
      decision === "restore"
        ? api.restore(shown.id, shown.version).then(() => t("review.told.restored"))
        : api.decide(shown.id, decision, shown.version).then(toldOf);
    kept.then((told) => {
      setDeciding({ pending: false, told });
      setDecided((count) => count + 1);
      // The test leaves the view: the one after it is shown, or else the first of the others, and the panel closes.
      const next = tests[tests.indexOf(shown) + 1] ?? tests.find((test) => test !== shown);
      window.location.hash = reviewHref({ view: place.view, remarks: place.remarks, id: next?.id });
    }, refused);
  };
  const controls: ReviewControls = {
    ...deciding,
    validate: () => decide({ status: "validated" }),
    restore: () => decide("restore"),
    correct: (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const correction = reviewCorrectionOf({ instruction: form.get("instruction"), remember: form.get("remember") === "on" });
      if (shown === undefined || typeof correction === "string") return;
      setDeciding({ pending: true });
      api.correct(shown.id, correction, shown.version).then(
        // The session that corrects the test is followed at once: the test comes back here once it ended.
        ({ session }) => (window.location.hash = hrefTo(`/agent/sessions/${session.id}`)),
        refused,
      );
    },
    setAside: (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const decision = reviewDecisionOf({
        status: "set_aside",
        reason: form.get("reason"),
        coveredBy: form.get("coveredBy"),
        note: form.get("note"),
        remember: form.get("remember") === "on",
      });
      if (typeof decision === "string") setDeciding({ pending: false, refusal: t("review.setAside.incomplete") });
      else decide(decision);
    },
  };
  useEffect(() => {
    const at = shown === undefined ? -1 : tests.indexOf(shown);
    const to = (rank: number) => () => {
      const test = tests[rank];
      if (test !== undefined) window.location.hash = reviewHref({ ...place, id: test.id });
    };
    // V validates the test shown, C opens the panel that asks for its correction and E the one that sets it aside, when it is one to review and no decision is under way.
    const reviewing = proposal.value?.status === "in_review" && !deciding.pending;
    const validate = () => {
      if (reviewing) controls.validate();
    };
    const open = (panel: string) => () => {
      if (reviewing) window.location.hash = withPanel(route, panel);
    };
    return hearShortcuts(document, { j: to(at + 1), k: to(at - 1), v: validate, c: open(CORRECT_PANEL), e: open(SET_ASIDE_PANEL) });
  });
  return <ReviewScreen project={project} route={route} place={place} queue={queue} controls={controls} {...(shown === undefined ? {} : { proposal })} />;
}
