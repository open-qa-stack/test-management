/** A step of a run, in the order they run: `reception` reads what a session asks first, and answers it or has tests designed. */
export type Step = "configuration" | "prerequisites" | "reception" | "cartography" | "reference" | "design" | "execution" | "summary";

/** A step a person may skip while it runs: the run goes on without what it would have given. */
export type SkippableStep = Extract<Step, "reference">;

/** The steps a person may skip while they run. */
export const SKIPPABLE_STEPS: readonly SkippableStep[] = ["reference"];

/** What a run works on, as its configuration resolved it. */
export interface RunScope {
  /** The environment it targets. */
  readonly environment: string;
  /** The identifiers of the applications the configuration declares. */
  readonly applications: readonly string[];
  /** The levels of the pyramid of tests its design is asked for, from the base. */
  readonly levels: readonly string[];
  /** The domains of the knowledge its design is kept to; left out for every domain. */
  readonly domains?: readonly string[];
  /** The guardrail of its autonomy, in minutes: when it stops the tasks of its agents still running. */
  readonly guardrailMinutes?: number;
}

/** An entry of the journal of a run. */
export interface RunEntry {
  /** When it happened, as an ISO 8601 date. */
  readonly at: string;
  readonly step: Step;
  /** `started` and `finished` frame each step; `info` and `error` tell what happened in it. */
  readonly event: "started" | "finished" | "info" | "error";
  readonly message: string;
  /** For `finished`: how long the step took, in milliseconds. */
  readonly durationMs?: number;
  /** For `finished`: how many requests the step sent to the model. */
  readonly modelRequests?: number;
  /** For the `finished` of the configuration: what the run works on. */
  readonly scope?: RunScope;
}

/**
 * Writes an entry of the journal as a line a person reads, the same whoever shows it.
 *
 * @param entry - The entry.
 * @returns The line, without its end: the step, what the entry is unless it only informs, the message, then the figures of a step that finished.
 */
export function entryLine(entry: RunEntry): string {
  const figures = [
    entry.durationMs === undefined ? undefined : `${Math.round(entry.durationMs / 100) / 10} s`,
    entry.modelRequests === undefined ? undefined : `${entry.modelRequests} model requests`,
  ].filter((figure) => figure !== undefined);
  return `[${entry.step}] ${entry.event === "info" ? "" : `${entry.event}: `}${entry.message}${figures.length === 0 ? "" : ` (${figures.join(", ")})`}`;
}
