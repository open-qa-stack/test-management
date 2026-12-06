import type { ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";

/** What a row of a list needs. */
export interface ListRowProps {
  /** What stands before the text: a monogram, an icon, a badge. */
  readonly leading?: ReactNode;
  readonly title: ReactNode;
  /** What says more under the title. */
  readonly description?: ReactNode;
  /** What stands at its right end: a count, a badge, a button. */
  readonly trailing?: ReactNode;
  /** Where the row leads; a row that leads somewhere ends with a chevron. */
  readonly href?: string;
  /** Whether a row that leads somewhere ends on a chevron; yes by default. */
  readonly chevron?: boolean;
  /** Whether the row stands in a list of its own rather than in a card: no inset at its sides, a line above each. */
  readonly flush?: boolean;
  /** Whether the row stands in a list on a sheet: set in from its sides, rounded, with no line between rows. */
  readonly inset?: boolean;
  /** Whether it is the row shown beside the list, tinted and its title set strong. */
  readonly current?: boolean;
  /** Whether a row set in runs its title on as many lines as it takes, rather than ending it on an ellipsis. */
  readonly wrap?: boolean;
}

/**
 * A row of a list on a card: what it is, what says more, and what stands at its end. A row that leads somewhere is
 * a link as a whole.
 *
 * @param props - The parts of the row and where it leads.
 * @returns The row.
 */
export function ListRow({
  leading,
  title,
  description,
  trailing,
  href,
  chevron = true,
  flush = false,
  inset = false,
  current = false,
  wrap = false,
}: ListRowProps): ReactNode {
  const kind = ["oq-row", flush ? "oq-row-flush" : "", inset ? "oq-row-inset" : "", wrap ? "oq-row-wrap" : ""].filter((part) => part !== "").join(" ");
  const content = (
    <>
      {leading !== undefined && <span className="oq-row-leading">{leading}</span>}
      <span className="oq-row-text">
        <span className="oq-row-title">{title}</span>
        {description !== undefined && <span className="oq-row-description">{description}</span>}
      </span>
      {trailing !== undefined && <span className="oq-row-trailing">{trailing}</span>}
    </>
  );
  if (href === undefined) return <div className={kind}>{content}</div>;
  return (
    <a className={`${kind} oq-row-link`} href={href} {...(current ? { "aria-current": "true" } : {})}>
      {content}
      {chevron && (
        <span className="oq-row-chevron">
          <Icon name="chevron-right" />
        </span>
      )}
    </a>
  );
}

/** What a list of facts, a term and its value each, needs. */
export interface FactsProps {
  readonly items: readonly { readonly term: ReactNode; readonly value: ReactNode }[];
  /** Whether the facts run down, a term and its value on each line, or across, each value under its term, side by side. */
  readonly direction?: "down" | "across";
}

/**
 * Facts, a term and its value on each line, as the details of a test or of an application; or side by side, each value
 * under its term, as what was said of a campaign.
 *
 * @param props - The facts and which way they run.
 * @returns The list.
 */
export function Facts({ items, direction = "down" }: FactsProps): ReactNode {
  return (
    <dl className={direction === "across" ? "oq-facts oq-facts-across" : "oq-facts"}>
      {items.map(({ term, value }, rank) => (
        <div key={rank} className="oq-fact">
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
