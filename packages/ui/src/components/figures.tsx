import type { ReactNode } from "react";

/** What a figure of a summary needs. */
export interface StatProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  /** What says more under the figure. */
  readonly note?: ReactNode;
  /** The colour of the figure, when it tells a state. */
  readonly tone?: "ok" | "ko";
  /** Where the figure leads: the list it counts. */
  readonly href?: string;
  /** Whether the list it counts is the one shown. */
  readonly current?: boolean;
}

/**
 * A figure of a summary, with its label above and a note under it. Given an address, it leads to what it counts.
 *
 * @param props - The label, the figure, the note, its tone and where it leads.
 * @returns The figure.
 */
export function Stat({ label, value, note, tone, href, current = false }: StatProps): ReactNode {
  const content = (
    <>
      <span className="oq-stat-label">{label}</span>
      <span className={tone === undefined ? "oq-stat-value" : `oq-stat-value oq-text-${tone}`}>{value}</span>
      {note !== undefined && <span className="oq-stat-note">{note}</span>}
    </>
  );
  if (href === undefined) return <div className="oq-stat">{content}</div>;
  return (
    <a className="oq-stat oq-stat-link" href={href} {...(current ? { "aria-current": "true" } : {})}>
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
