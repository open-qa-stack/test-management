import type { PassStep, SessionPhase, Turn } from "@open-qa-stack/domain/sessions";
import type { ShownStep } from "./playback.ts";

/** Where a phase of a session is: over, the one its agents work in, or the one it stopped in without ending. */
export type PhaseState = "done" | "current" | "interrupted";

/** The phases of the cartography, which a session tells as one. */
const CARTOGRAPHY: ReadonlySet<SessionPhase> = new Set(["survey", "card", "consolidation", "knowledge-base"]);

/** A family of phases: one phase of the work, the cartography for all of its parts. */
export type PhaseFamily = SessionPhase | "cartography";

/** A phase of a session as its conversation shows it: the turns from the pass that opens it to the next. */
export interface PhaseView {
  /** What names it among what the person unfolded, from the rank of its first step: `phase-12`. */
  readonly key: string;
  readonly family: PhaseFamily;
  /** The title of the pass that opens it. */
  readonly title: string;
  /** The pass that opens it. */
  readonly pass: PassStep;
  /** Its turns, the pass that opens it left out. */
  readonly turns: readonly Turn<ShownStep>[];
  /** The time of its first step, and of its last. */
  readonly from: string;
  readonly to: string;
  /** How many tests were written in it. */
  readonly written: number;
  /** Whether it holds what the session produced. */
  readonly produced: boolean;
  readonly state: PhaseState;
  /** The phases it gathers, when it is the preparation of a session whose agents work. */
  readonly parts?: readonly PhaseView[];
}

/** The conversation of a session: what opened it, then its phases. */
export interface Conversation {
  /** The turns before the first phase: the request, and what the person said before the agents started. */
  readonly head: readonly Turn<ShownStep>[];
  readonly phases: readonly PhaseView[];
}

/** Where a session is, as its phases tell it. */
export type SessionEnding = "live" | "interrupted" | "ended";

/** The family of a phase. */
export function familyOf(phase: SessionPhase): PhaseFamily {
  return CARTOGRAPHY.has(phase) ? "cartography" : phase;
}

/** The pass a turn opens with, when it is the card of one. */
function passOf(turn: Turn<ShownStep>): PassStep | undefined {
  return turn.kind === "card" && turn.shown.step.kind === "pass" ? turn.shown.step : undefined;
}

/** The steps of a turn. */
function itemsOf(turn: Turn<ShownStep>): readonly ShownStep[] {
  return "items" in turn ? turn.items : [turn.shown];
}

/** Whether a pass opens a phase of its own: one that is no part of another, and no later part of the cartography. */
function opens(pass: PassStep, current: PhaseFamily | undefined): boolean {
  if (pass.minor === true) return false;
  return !(familyOf(pass.phase) === "cartography" && current === "cartography");
}

/**
 * Splits the turns of a session into its phases: each pass that is no part of another opens one, the parts of the
 * cartography but the first excepted, which stay in its phase.
 *
 * @param turns - The turns of the conversation, in order.
 * @param ending - Where the session is: its last phase goes on while it does, and the one it stopped in, with its summary, did not end.
 * @returns What opened the session, then its phases, in order.
 */
export function conversationOf(turns: readonly Turn<ShownStep>[], ending: SessionEnding): Conversation {
  const head: Turn<ShownStep>[] = [];
  const opened: { readonly pass: PassStep; readonly rank: number; readonly turns: Turn<ShownStep>[] }[] = [];
  for (const turn of turns) {
    const last = opened.at(-1);
    if (turn.kind === "card" && turn.shown.step.kind === "pass" && opens(turn.shown.step, last === undefined ? undefined : familyOf(last.pass.phase)))
      opened.push({ pass: turn.shown.step, rank: turn.shown.index, turns: [] });
    else if (last === undefined) head.push(turn);
    else last.turns.push(turn);
  }
  const working = opened.findLastIndex(({ pass }) => pass.phase !== "summary");
  const phases = opened.map(({ pass, rank, turns: held }, index): PhaseView => {
    const steps = held.flatMap(itemsOf);
    const stopped = ending === "interrupted" && (index === working || pass.phase === "summary");
    return {
      key: `phase-${rank}`,
      family: familyOf(pass.phase),
      title: pass.title,
      pass,
      turns: held,
      from: pass.at,
      to: steps.at(-1)?.step.at ?? pass.at,
      written: held.filter((turn) => passOf(turn)?.phase === "write").length,
      produced: held.some((turn) => turn.kind === "card" && turn.shown.step.kind === "outcome"),
      state: stopped ? "interrupted" : ending === "live" && index === opened.length - 1 ? "current" : "done",
    };
  });
  return { head, phases };
}

/** The phases that set a session up, which the thread tells within the phase that follows them. */
const SETUP: ReadonlySet<PhaseFamily> = new Set(["configuration", "prerequisites"]);

/** The phases that prepare the work of a session, which the thread of a session whose agents work tells as one. */
const PREPARATION: ReadonlySet<PhaseFamily> = new Set(["configuration", "prerequisites", "reception", "cartography"]);

/**
 * Gathers the phases that prepare the work of a session into one, which keeps the key and the start of the first, and
 * the rest of the last.
 *
 * @param phases - The phases, in order.
 * @returns The phases, those that prepare the work at their head gathered.
 */
function prepared(phases: readonly PhaseView[]): readonly PhaseView[] {
  const count = phases.findIndex(({ family }) => !PREPARATION.has(family));
  const parts = phases.slice(0, count === -1 ? phases.length : count);
  const [first, last] = [parts[0], parts.at(-1)];
  if (first === undefined || last === undefined) return phases;
  return [{ ...last, key: first.key, from: first.from, turns: parts.flatMap(({ turns }) => turns), parts }, ...phases.slice(parts.length)];
}

/**
 * The phases as the thread lists them: the setup of the session within the phase that follows it, its turns first,
 * and the passes of the plan of one level in a row on one line, so that each line is a step of the work the person
 * recognises. While the agents work, all that prepared their work is one line, as their boards show it.
 *
 * @param all - The phases, in order.
 * @param ending - Where the session is.
 * @returns The lines of the thread, in order: each keeps the key and the start of its first phase, and the rest of
 * its last; a setup nothing follows yet keeps its own lines.
 */
export function rowsOf(all: readonly PhaseView[], ending: SessionEnding = "ended"): PhaseView[] {
  const phases = ending === "live" ? prepared(all) : all;
  const rows: PhaseView[] = [];
  let setup: PhaseView[] = [];
  for (const phase of phases) {
    if (SETUP.has(phase.family) && phase.parts === undefined) {
      setup.push(phase);
      continue;
    }
    const first = setup[0];
    const row = first === undefined ? phase : { ...phase, key: first.key, from: first.from, turns: [...setup.flatMap(({ turns }) => turns), ...phase.turns] };
    setup = [];
    const last = rows.at(-1);
    if (last?.family === "plan" && row.family === "plan" && last.title === row.title)
      rows[rows.length - 1] = {
        ...row,
        key: last.key,
        pass: last.pass,
        from: last.from,
        turns: [...last.turns, ...row.turns],
        written: last.written + row.written,
        produced: last.produced || row.produced,
      };
    else rows.push(row);
  }
  return [...rows, ...setup];
}

/**
 * Whether a phase opens by itself: the one the agents work in, the one the session stopped in, the summary, the
 * reception on a line of its own, where what was asked is answered, and the one that holds what the session produced.
 *
 * @param phase - The phase.
 * @returns Whether it is open until the person folds it.
 */
export function opensByItself(phase: PhaseView): boolean {
  if (phase.state !== "done" || phase.produced) return true;
  return phase.parts === undefined && (phase.family === "summary" || phase.family === "reception");
}

/** Phases that follow one another in one family, as the line of the state of a session tells them. */
export interface PhaseGroup {
  readonly family: PhaseFamily;
  /** The title of its first phase. */
  readonly title: string;
  /** How many phases it holds. */
  readonly count: number;
  /** The state of its last phase. */
  readonly state: PhaseState;
}

/**
 * Gathers the phases that follow one another in one family, the passes of the plan of each level of a round in a row.
 *
 * @param phases - The phases, in order.
 * @returns The groups, in order.
 */
export function groupsOf(phases: readonly PhaseView[]): PhaseGroup[] {
  const groups: PhaseGroup[] = [];
  for (const phase of phases) {
    const last = groups.at(-1);
    if (last?.family === phase.family) groups[groups.length - 1] = { ...last, count: last.count + 1, state: phase.state };
    else groups.push({ family: phase.family, title: phase.pass.title, count: 1, state: phase.state });
  }
  return groups;
}
