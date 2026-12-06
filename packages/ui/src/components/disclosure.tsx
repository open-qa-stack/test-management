import type { ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";

/** What a disclosure needs. */
export interface DisclosureProps {
  /** What it holds, in a few words. */
  readonly title: ReactNode;
  /** What says more at the right of its title, such as the list of what it holds. */
  readonly hint?: ReactNode;
  /** Whether it shows what it holds at first. */
  readonly open?: boolean;
  /** What it holds. */
  readonly children: ReactNode;
}

/**
 * A card folded on its title, as the technical details of a test: what only some readers need stays a press away,
 * the chevron turned down while it shows.
 *
 * @param props - Its title, what says more, whether it shows at first, and what it holds.
 * @returns The disclosure.
 */
export function Disclosure({ title, hint, open = false, children }: DisclosureProps): ReactNode {
  return (
    <details className="oq-disclosure" {...(open ? { open: true } : {})}>
      <summary className="oq-disclosure-summary">
        <Icon name="chevron-right" />
        <span className="oq-disclosure-title">{title}</span>
        {hint !== undefined && <span className="oq-disclosure-hint">{hint}</span>}
      </summary>
      <div className="oq-disclosure-body">{children}</div>
    </details>
  );
}
