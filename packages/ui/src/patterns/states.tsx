import type { ReactNode } from "react";
import { Mark, type MarkState } from "../foundations/mark.tsx";

/** What an empty state needs. */
export interface EmptyStateProps {
  /** What the mark tells: nothing here yet by default, at work while something opens, failing when the instance is out of reach. */
  readonly state?: Extract<MarkState, "empty" | "busy" | "failing" | "idle">;
  /** What is missing, in a few words. */
  readonly title: ReactNode;
  /** Why, and what to do about it. */
  readonly children?: ReactNode;
  /** What it offers to do. */
  readonly actions?: ReactNode;
}

/**
 * What a list or a page shows when it has nothing to show: the mark, what is missing, why, and what to do.
 *
 * @param props - The state, the title, the explanation and the actions.
 * @returns The empty state.
 */
export function EmptyState({ state = "empty", title, children, actions }: EmptyStateProps): ReactNode {
  return (
    <div className="oq-empty">
      <Mark state={state} size="xl" />
      <h3 className="oq-empty-title">{title}</h3>
      {children !== undefined && <p className="oq-empty-text">{children}</p>}
      {actions !== undefined && <div className="oq-empty-actions">{actions}</div>}
    </div>
  );
}

/** What a notice needs. */
export interface NoticeProps {
  /** Its tone: a failure to read, a warning, or a fact. */
  readonly tone: "ko" | "warn" | "info";
  readonly children: ReactNode;
  /** What stands before its words, such as the icon of a failure. */
  readonly leading?: ReactNode;
  /** What it offers to do, at its right end. */
  readonly action?: ReactNode;
}

/**
 * A line across a page that tells what a person should know before the rest: failures found, a warning.
 *
 * @param props - The tone, what leads it, the words and the action.
 * @returns The notice.
 */
export function Notice({ tone, children, leading, action }: NoticeProps): ReactNode {
  return (
    <div className={`oq-notice oq-notice-${tone}`} role={tone === "ko" ? "alert" : "status"}>
      {leading}
      <span className="oq-notice-text">{children}</span>
      {action}
    </div>
  );
}
