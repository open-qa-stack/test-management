import type { ReactNode } from "react";
import { OutcomeIcon } from "./outcome-icon.tsx";

/** The colour family of a status: what it says of the thing it marks. */
export type StatusTone = "ok" | "ko" | "warn" | "ai" | "info" | "neutral" | "outline";

/** What a status needs. */
export interface StatusProps {
  /** Its colour family. */
  readonly tone: StatusTone;
  /** Its label. */
  readonly children: ReactNode;
}

/** The outcome of a test: it passed, it failed, or it was never run. */
export type Outcome = "passed" | "failed" | "not-run";

/** The tone of each outcome. */
const OUTCOME_TONES = { passed: "ok", failed: "ko", "not-run": "neutral" } as const satisfies Record<Outcome, StatusTone>;

/**
 * A short label on a tinted background, led by a dot of its colour: the state of a campaign, of a defect.
 *
 * @param props - The tone and the label.
 * @returns The status.
 */
export function Status({ tone, children }: StatusProps): ReactNode {
  return <span className={`oq-status oq-tone-${tone}`}>{children}</span>;
}

/** What the outcome of a test needs. */
export interface OutcomeBadgeProps {
  /** The outcome. */
  readonly outcome: Outcome;
  /** Its words, in the language of the screen. */
  readonly children: ReactNode;
}

/**
 * The outcome of a test, led by its icon, which says it to whoever does not tell the colours apart.
 *
 * @param props - The outcome and its words.
 * @returns The badge.
 */
export function OutcomeBadge({ outcome, children }: OutcomeBadgeProps): ReactNode {
  return (
    <span className={`oq-status oq-status-outcome oq-tone-${OUTCOME_TONES[outcome]}`}>
      <OutcomeIcon outcome={outcome} size={13} />
      {children}
    </span>
  );
}

/** What a tag needs. */
export interface TagProps {
  /** Its label. */
  readonly children: ReactNode;
  /** Whether its label is code, a name or a path, set in the monospaced face. */
  readonly code?: boolean;
}

/**
 * A neutral label that classifies, such as the level of a test, with no state to tell.
 *
 * @param props - The label.
 * @returns The tag.
 */
export function Tag({ children, code = false }: TagProps): ReactNode {
  return <span className={code ? "oq-tag oq-tag-code" : "oq-tag"}>{children}</span>;
}

/** What a label of a category needs. */
export interface CategoryLabelProps {
  /** The category, one of the six an application takes its colour from. */
  readonly category: 1 | 2 | 3 | 4 | 5 | 6;
  /** Its words, such as the name of the application. */
  readonly children: ReactNode;
}

/**
 * The name of what belongs to a category, such as the application of a test, led by a square of the colour of the
 * category: lighter than a monogram, for a line of a list.
 *
 * @param props - The category and the words.
 * @returns The label.
 */
export function CategoryLabel({ category, children }: CategoryLabelProps): ReactNode {
  return <span className={`oq-category-label oq-category-label-${category}`}>{children}</span>;
}

/** What a count needs. */
export interface CountProps {
  /** The number. */
  readonly value: number;
  /** Its tone: a count that asks for something, such as failures, takes the colour of what it asks. */
  readonly tone?: "ko" | "primary" | "neutral";
  /** What it counts, which assistive technologies read. */
  readonly label: string;
}

/**
 * A small number beside an entry of a menu or a tab: only a count that asks a person to act is shown.
 *
 * @param props - The number, its tone and what it counts.
 * @returns The count.
 */
export function Count({ value, tone = "neutral", label }: CountProps): ReactNode {
  return (
    <span className={`oq-count oq-count-${tone}`} title={label}>
      <span aria-hidden="true">{value}</span>
      <span className="oq-visually-hidden">{label}</span>
    </span>
  );
}

/** What a key of the keyboard needs. */
export interface KbdProps {
  /** The key, as printed on it. */
  readonly children: ReactNode;
}

/**
 * A key of the keyboard, as a shortcut shows it.
 *
 * @param props - The key.
 * @returns The key.
 */
export function Kbd({ children }: KbdProps): ReactNode {
  return <kbd className="oq-kbd">{children}</kbd>;
}
