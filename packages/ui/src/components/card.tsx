import type { ReactNode } from "react";

/** What a card needs. */
export interface CardProps {
  /** Its title; none for a card without a header. */
  readonly title?: ReactNode;
  /** What says more under the title, in a lighter text. */
  readonly description?: ReactNode;
  /** What the header holds at its right end: a link, a button. */
  readonly actions?: ReactNode;
  /** How far its content stands from its edges: the usual inset, a roomier one, or none for a list that runs to the edges. */
  readonly padding?: "md" | "lg" | "none";
  /** Whether it asks for attention: the frame of a question of the agents, of an analysis. */
  readonly emphasis?: boolean;
  /** Its identifier, for a link to lead to it. */
  readonly id?: string;
  /** What it holds, which makes it a region assistive technologies name, when it has no title to name it. */
  readonly label?: string;
  /** Where it leads, for a card that is a link as a whole, as an application among the others. */
  readonly href?: string;
  /** Its content. */
  readonly children?: ReactNode;
}

/**
 * A white surface resting on the sheet, with a header when it has a title, or named by its label when it has none; a link
 * as a whole when it leads somewhere.
 *
 * @param props - The header, the content and how the card stands.
 * @returns The card.
 */
export function Card({ title, description, actions, padding = "md", emphasis = false, id, label, href, children }: CardProps): ReactNode {
  const classes = ["oq-card", `oq-card-${padding}`, emphasis ? "oq-card-emphasis" : "", href === undefined ? "" : "oq-card-link"]
    .filter((part) => part !== "")
    .join(" ");
  const Frame = href === undefined ? "section" : "a";
  return (
    <Frame
      className={classes}
      {...(id === undefined ? {} : { id })}
      {...(label === undefined ? {} : { "aria-label": label })}
      {...(href === undefined ? {} : { href })}
    >
      {title !== undefined && (
        <header className="oq-card-header">
          <div className="oq-card-heading">
            <h3 className="oq-card-title">{title}</h3>
            {description !== undefined && <p className="oq-card-description">{description}</p>}
          </div>
          {actions !== undefined && <div className="oq-card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </Frame>
  );
}

/** What a heading over a group needs. */
export interface OverlineProps {
  /** Its words. */
  readonly children: ReactNode;
}

/**
 * The small heading in capitals over a group of a menu, a list or a dialog.
 *
 * @param props - Its words.
 * @returns The heading.
 */
export function Overline({ children }: OverlineProps): ReactNode {
  return <h4 className="oq-overline">{children}</h4>;
}
