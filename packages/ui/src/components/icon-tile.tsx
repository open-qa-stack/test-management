import type { ReactNode } from "react";
import { Icon, type IconName } from "../foundations/icon.tsx";

/** What an icon on a tile needs. */
export interface IconTileProps {
  /** The icon it bears. */
  readonly name: IconName;
  /**
   * Its tone: the soft primary of an item of a kind, as a block of a table, by default; or the neutral of a thing that
   * has no colour of its own nor a state to tell, as a source of the knowledge, at the size of a monogram.
   */
  readonly tone?: "primary" | "neutral";
}

/**
 * An icon on a square tile, before the title of an item.
 *
 * @param props - The icon and its tone.
 * @returns The tile, which assistive technologies pass over.
 */
export function IconTile({ name, tone = "primary" }: IconTileProps): ReactNode {
  return (
    <span className={tone === "neutral" ? "oq-icon-tile oq-icon-tile-neutral" : "oq-icon-tile"} aria-hidden="true">
      <Icon name={name} />
    </span>
  );
}
