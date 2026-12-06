import type { ReactNode } from "react";

/** What a swatch needs. */
export interface SwatchProps {
  /** The category whose colour it shows, as an application takes it. */
  readonly category: 1 | 2 | 3 | 4 | 5 | 6;
  /** The name it stands before; none for the swatch alone, which assistive technologies skip. */
  readonly children?: ReactNode;
}

/**
 * A small square in the colour of a category, where a monogram would weigh too much: before the name of an
 * application in a tree, a heading or a line of facts.
 *
 * @param props - The category, and the name it stands before.
 * @returns The swatch.
 */
export function Swatch({ category, children }: SwatchProps): ReactNode {
  const square = <span className={`oq-swatch oq-swatch-category-${category}`} aria-hidden="true" />;
  if (children === undefined) return square;
  return (
    <span className="oq-swatch-named">
      {square}
      {children}
    </span>
  );
}
