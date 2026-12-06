import type { ReactNode } from "react";

/** What a figure of a summary needs. */
export interface StatProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  /** What stands beside the figure, on its line, such as the bar of what it counts. */
  readonly beside?: ReactNode;
  /** What says more under the figure. */
  readonly note?: ReactNode;
  /** The colour of the figure, when it tells a state. */
  readonly tone?: "ok" | "ko";
  /** The colour of the note, when it is the note that tells a state. */
  readonly noteTone?: "ok" | "ko";
  /** Whether it stands in a row of figures on a card rather than on a card of its own: no surface, a line before each but the first. */
  readonly flush?: boolean;
  /** Where the figure leads: the list it counts. */
  readonly href?: string;
  /** Whether the list it counts is the one shown. */
  readonly current?: boolean;
}

/** The class of a text in a tone, or of a text without one. */
function toned(base: string, tone: "ok" | "ko" | undefined): string {
  return tone === undefined ? base : `${base} oq-text-${tone}`;
}

/**
 * A figure of a summary, with its label above and a note under it, on a card of its own or flush in a row of figures.
 * Given an address, it leads to what it counts.
 *
 * @param props - The label, the figure and what stands beside it, the note, their tones, how it stands and where it leads.
 * @returns The figure.
 */
export function Stat({ label, value, beside, note, tone, noteTone, flush = false, href, current = false }: StatProps): ReactNode {
  const figure = <span className={toned("oq-stat-value", tone)}>{value}</span>;
  const content = (
    <>
      <span className="oq-stat-label">{label}</span>
      {beside === undefined ? (
        figure
      ) : (
        <span className="oq-stat-line">
          {figure}
          <span className="oq-stat-beside">{beside}</span>
        </span>
      )}
      {note !== undefined && <span className={toned("oq-stat-note", noteTone)}>{note}</span>}
    </>
  );
  const kind = flush ? "oq-stat oq-stat-flush" : "oq-stat";
  if (href === undefined) return <div className={kind}>{content}</div>;
  return (
    <a className={`${kind} oq-stat-link`} href={href} {...(current ? { "aria-current": "true" } : {})}>
      {content}
    </a>
  );
}

/** What a score needs. */
export interface ScoreProps {
  /** The figure, such as how many tests passed. */
  readonly value: ReactNode;
  /** What it counts, out of what, after it in a lighter text, such as “/ 34 passed”. */
  readonly note: ReactNode;
}

/**
 * A figure that sums up a set at a glance, large, with what it counts after it on the same line, such as the tests of
 * an execution that passed.
 *
 * @param props - The figure and what it counts.
 * @returns The score.
 */
export function Score({ value, note }: ScoreProps): ReactNode {
  return (
    <span className="oq-score">
      <span className="oq-score-value">{value}</span>
      <span className="oq-score-note">{note}</span>
    </span>
  );
}

/** What a bar of outcomes needs. */
export interface OutcomeBarProps {
  readonly passed: number;
  readonly failed: number;
  readonly notRun: number;
  /** What the bar says, in words, for whoever does not see it. */
  readonly label: string;
  /** Its thickness. */
  readonly size?: "sm" | "md";
}

/**
 * The outcomes of a set of tests as one bar: what passed, then what failed, then what did not run.
 *
 * @param props - The counts and what they say.
 * @returns The bar.
 */
export function OutcomeBar({ passed, failed, notRun, label, size = "md" }: OutcomeBarProps): ReactNode {
  const parts = [
    ["ok", passed],
    ["ko", failed],
    ["none", notRun],
  ] as const;
  return (
    <span className={`oq-outcome-bar oq-outcome-bar-${size}`} role="img" aria-label={label}>
      {parts
        .filter(([, count]) => count > 0)
        .map(([tone, count]) => (
          <span key={tone} className={`oq-outcome-bar-${tone}`} style={{ flexGrow: count }} />
        ))}
    </span>
  );
}

/** What a progress needs. */
export interface ProgressProps {
  /** How far it went, from 0 to 1; none while it cannot tell. */
  readonly value?: number;
  readonly label: string;
}

/**
 * How far a work went: a bar that fills, or that runs while it cannot tell.
 *
 * @param props - How far, and what it is.
 * @returns The bar.
 */
export function Progress({ value, label }: ProgressProps): ReactNode {
  return (
    <span
      className="oq-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      {...(value === undefined ? {} : { "aria-valuenow": Math.round(value * 100) })}
    >
      <span
        className={value === undefined ? "oq-progress-fill oq-progress-running" : "oq-progress-fill"}
        style={value === undefined ? {} : { width: `${Math.round(value * 100)}%` }}
      />
    </span>
  );
}
