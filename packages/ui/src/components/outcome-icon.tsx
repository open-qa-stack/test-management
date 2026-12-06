import type { ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";
import type { Outcome } from "./status.tsx";

/** What the icon of an outcome needs. */
export interface OutcomeIconProps {
  /** The outcome; a flaky test passed, after a retry. */
  readonly outcome: Outcome | "flaky";
  /** Its side, in pixels: the size of a badge, of a line or of a step. */
  readonly size?: 12 | 13 | 16 | 18;
  /** Its words, which assistive technologies read; none when the words beside it say it already. */
  readonly label?: string;
}

/** The drawing of each outcome: a flaky test passed. */
const DRAWINGS = { passed: "passed", flaky: "passed", failed: "failed", "not-run": "not-run" } as const;

/**
 * The outcome of a test as an icon alone, at the head of a row: a failure filled, so that it stands out of a list
 * where every other test passed; a pass outlined; a test never run dotted.
 *
 * @param props - The outcome, its size and its words.
 * @returns The icon.
 */
export function OutcomeIcon({ outcome, size = 16, label }: OutcomeIconProps): ReactNode {
  const named = label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label };
  return (
    <span className={`oq-outcome-icon oq-outcome-icon-${outcome}`} {...named}>
      <Icon name={DRAWINGS[outcome]} size={size} />
    </span>
  );
}
