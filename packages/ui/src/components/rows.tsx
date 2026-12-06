import type { ReactNode } from "react";
import { Icon } from "./icon.tsx";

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
}

/**
 * A row of a list on a card: what it is, what says more, and what stands at its end. A row that leads somewhere is
 * a link as a whole.
 *
 * @param props - The parts of the row and where it leads.
 * @returns The row.
 */
export function ListRow({ leading, title, description, trailing, href }: ListRowProps): ReactNode {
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
  if (href === undefined) return <div className="oq-row">{content}</div>;
  return (
    <a className="oq-row oq-row-link" href={href}>
      {content}
      <span className="oq-row-chevron">
        <Icon name="chevron-right" />
      </span>
    </a>
  );
}

/** What a list of facts, a term and its value each, needs. */
export interface FactsProps {
  readonly items: readonly { readonly term: ReactNode; readonly value: ReactNode }[];
}

/**
 * Facts, a term and its value on each line, as the details of a test or of an application.
 *
 * @param props - The facts.
 * @returns The list.
 */
export function Facts({ items }: FactsProps): ReactNode {
  return (
    <dl className="oq-facts">
      {items.map(({ term, value }, rank) => (
        <div key={rank} className="oq-fact">
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
