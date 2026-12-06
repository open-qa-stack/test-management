import type { ReactNode } from "react";

/** A step of the breadcrumb: where it leads, if anywhere. */
export interface Crumb {
  readonly label: ReactNode;
  readonly href?: string;
}

/** What the header of a page needs. */
export interface PageHeaderProps {
  /** The title of the page. */
  readonly title: ReactNode;
  /** Where the page stands, from the top; none on a screen of the menu. */
  readonly crumbs?: readonly Crumb[];
  /** What the breadcrumb is called, for assistive technologies. */
  readonly crumbsLabel?: string;
  /** What the page says of itself under its title: a sentence, or facts. */
  readonly meta?: ReactNode;
  /** The actions of the page, the primary one last. */
  readonly actions?: ReactNode;
}

/**
 * The head of a page: its breadcrumb, its title, what it says of itself, and its actions at the right.
 *
 * @param props - The title, the breadcrumb, the facts and the actions.
 * @returns The header.
 */
export function PageHeader({ title, crumbs = [], crumbsLabel = "Breadcrumb", meta, actions }: PageHeaderProps): ReactNode {
  return (
    <header className="oq-page-header">
      <div className="oq-page-heading">
        {crumbs.length > 0 && (
          <nav className="oq-crumbs" aria-label={crumbsLabel}>
            <ol>
              {crumbs.map(({ label, href }, rank) => (
                <li key={rank}>{href === undefined ? <span>{label}</span> : <a href={href}>{label}</a>}</li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="oq-page-title" tabIndex={-1}>
          {title}
        </h1>
        {meta !== undefined && <div className="oq-page-meta">{meta}</div>}
      </div>
      {actions !== undefined && <div className="oq-page-actions">{actions}</div>}
    </header>
  );
}

/** What a list of facts needs. */
export interface MetaLineProps {
  /** The facts, each a short piece of text or a badge. */
  readonly items: readonly ReactNode[];
}

/**
 * Facts in a row, set apart by a middle dot, as under the title of a page or of a row.
 *
 * @param props - The facts.
 * @returns The facts.
 */
export function MetaLine({ items }: MetaLineProps): ReactNode {
  return (
    <span className="oq-meta">
      {items.map((item, rank) => (
        <span key={rank} className="oq-meta-item">
          {item}
        </span>
      ))}
    </span>
  );
}
