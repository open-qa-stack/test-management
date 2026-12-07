import { Icon as Glyph } from "@open-qa-stack/ui";
import type { MouseEvent, ReactNode, SyntheticEvent } from "react";
import { t } from "../i18n/i18n.ts";
import { Icon } from "../ui/icon.tsx";
import { opensByItself, type PhaseFamily, type PhaseState, type PhaseView } from "./session-phases.ts";

/** The mark of the state of a phase: a tick on the line of the summary, a ticked circle at the head of its row. */
export function PhaseMark({ state, circled = false }: { readonly state: PhaseState; readonly circled?: boolean }): ReactNode {
  if (state === "current") return <span className="spinner" role="img" aria-label={t("phases.states.current")} />;
  return (
    <span className={`phase-mark ${state}`} role="img" aria-label={t(`phases.states.${state}`)}>
      {state === "done" && circled ? <Glyph name="passed" /> : <Icon name={state === "done" ? "check" : "pause"} />}
    </span>
  );
}

/**
 * How a phase reads: the cartography as one, any other by the title of its pass.
 *
 * @param phase - The family of the phase, and the title of its pass.
 * @returns Its title.
 */
export function phaseTitle(phase: { readonly family: PhaseFamily; readonly title: string; readonly parts?: readonly PhaseView[] }): string {
  if (phase.parts !== undefined) return t("phases.preparation");
  return phase.family === "cartography" ? t("phases.cartography") : phase.title;
}

/** The name of a part of the preparation, as its line lists it: `cartographie`. */
function partName(part: PhaseView): string {
  const title = phaseTitle(part);
  return title.charAt(0).toLocaleLowerCase() + title.slice(1);
}

/**
 * What came of a phase, in a few words: that it goes on or stopped, what the preparation went through, that the
 * reception reworded the request once its agent spoke, the sources the cartography read, the tests a plan wrote.
 */
function resultOf(phase: PhaseView, sources: number, tally: string | undefined): string | undefined {
  if (phase.state === "current") return t("phases.states.current");
  if (phase.state === "interrupted") return t("phases.states.interrupted");
  if (phase.parts !== undefined) return phase.parts.map(partName).join(", ");
  if (phase.family === "reception") return phase.turns.some((turn) => turn.kind === "agent") ? t("phases.reformulated") : undefined;
  if (phase.family === "cartography") return t("facts.sourcesRead", { count: sources });
  if (phase.family === "plan") return phase.written === 0 ? t("phases.noTest") : t("phases.written", { count: phase.written });
  return phase.family === "summary" ? tally : undefined;
}

/** A time to the minute, as a line of the thread tells it: `23:52` for `23:52:08`. */
function minuteOf(at: string): string {
  return at.slice(0, 5);
}

/** When a phase ran, to the minute: one time for a phase of one step, its start and its end otherwise. */
function spanOf(phase: PhaseView): string {
  return phase.from === phase.to ? minuteOf(phase.from) : `${minuteOf(phase.from)} → ${minuteOf(phase.to)}`;
}

/** What a row of a phase needs. */
export interface PhaseRowProps {
  readonly phase: PhaseView;
  /** How many sources the session read, which the cartography tells. */
  readonly sources: number;
  /** What the session produced, in a few words, which its summary tells. */
  readonly tally: string | undefined;
  /** Whether every phase is open, whatever the person folded. */
  readonly allOpen: boolean;
  /** Whether something in it calls for it open, such as the look of one of its actions. */
  readonly forced: boolean;
  /** What the person unfolded, or folded of what opens by itself. */
  readonly unfolded: readonly string[];
  readonly onUnfold: (key: string) => void;
  /** How a person skips the phase while it runs, for a step a person may skip; none otherwise. */
  readonly skip?: PhaseSkip;
  readonly children: ReactNode;
}

/** How a person skips a phase while it runs. */
export interface PhaseSkip {
  /** Whether the person already asked for it: the instance stops the step at its next beat. */
  readonly asked: boolean;
  readonly onSkip: () => void;
}

/**
 * A phase of a session, on one line that unfolds on its turns: its state, its title, what came of it and when it
 * ran, after what it makes of the request when its pass says it. The phase the agents work in, the one the session stopped in and the summary are open until the person folds
 * them; the others are folded until the person unfolds them.
 *
 * @param props - The phase, what it holds, and what the person unfolded.
 * @returns The row.
 */
export function PhaseRow({ phase, sources, tally, allOpen, forced, unfolded, onUnfold, skip, children }: PhaseRowProps): ReactNode {
  const open = allOpen || forced || opensByItself(phase) !== unfolded.includes(phase.key);
  // The browser tells each change of the fold, the one this element was drawn with too: only the person's is kept.
  const toggled = (event: SyntheticEvent<HTMLDetailsElement>): void => {
    if (event.currentTarget.open !== open) onUnfold(phase.key);
  };
  // A button in the summary of the row would fold it too: only the skip is asked.
  const skipped = (event: MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    skip?.onSkip();
  };
  const result = [phase.pass.summary, resultOf(phase, sources, tally)].filter((part) => part !== undefined && part !== "").join(" · ");
  return (
    <details className={`phase ${phase.state}`} open={open} onToggle={toggled}>
      <summary>
        <PhaseMark state={phase.state} circled />
        <span className="phase-what">
          <b className="phase-title">{phaseTitle(phase)}</b>
          {result !== "" && <span className="phase-result">{result}</span>}
        </span>
        <span className="phase-at">{spanOf(phase)}</span>
        {skip !== undefined && (
          <button type="button" className="btn sm" disabled={skip.asked} aria-label={t("phases.skipLabel", { title: phaseTitle(phase) })} onClick={skipped}>
            {t(skip.asked ? "phases.skipAsked" : "phases.skip")}
          </button>
        )}
        <Icon name="chevron" />
      </summary>
      <div className="phase-turns">{children}</div>
    </details>
  );
}
