import type { ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";

/** What a tree needs. */
export interface TreeProps {
  /** What the tree chooses, for assistive technologies. */
  readonly label: string;
  /** Its entries and its headings, in order. */
  readonly children: ReactNode;
}

/**
 * A tree of links down the side of a screen, as the folders of the tests: entries that lead to a part of a list,
 * some under others, set apart in sections by headings.
 *
 * @param props - What it chooses, and its entries.
 * @returns The tree.
 */
export function Tree({ label, children }: TreeProps): ReactNode {
  return (
    <nav className="oq-tree" aria-label={label}>
      {children}
    </nav>
  );
}

/** What an entry of a tree needs. */
export interface TreeItemProps {
  readonly label: ReactNode;
  readonly href: string;
  /** Whether it is the entry shown. */
  readonly current?: boolean;
  /** How deep it stands: under nothing, or under another entry. */
  readonly depth?: 0 | 1;
  /** Whether it holds other entries, and whether they show; none for an entry that holds none. */
  readonly folder?: "open" | "closed";
  /** What stands before its label, such as the swatch of an application. */
  readonly leading?: ReactNode;
  /** What stands at its end, such as a count of failures. */
  readonly trailing?: ReactNode;
}

/**
 * An entry of a tree: the chevron of an entry that holds others, turned down while they show, then what leads its
 * label, its label cut short when too long, and what stands at its end. The entry shown is tinted.
 *
 * @param props - Its label, where it leads, how deep it stands, and what stands around its label.
 * @returns The entry.
 */
export function TreeItem({ label, href, current = false, depth = 0, folder, leading, trailing }: TreeItemProps): ReactNode {
  const kind = ["oq-tree-item", depth === 1 ? "oq-tree-item-nested" : "", folder === "open" ? "oq-tree-item-open" : ""].filter((part) => part !== "").join(" ");
  return (
    <a className={kind} href={href} {...(current ? { "aria-current": "page" } : {})}>
      <span className="oq-tree-toggle">{folder !== undefined && <Icon name="chevron-right" size={12} />}</span>
      {leading}
      <span className="oq-tree-label">{label}</span>
      {trailing}
    </a>
  );
}

/** What a heading of a tree needs. */
export interface TreeHeadingProps {
  readonly children: ReactNode;
}

/**
 * The heading of a section of a tree, ruled off from the entries above it.
 *
 * @param props - Its words.
 * @returns The heading.
 */
export function TreeHeading({ children }: TreeHeadingProps): ReactNode {
  return <h2 className="oq-tree-heading">{children}</h2>;
}
