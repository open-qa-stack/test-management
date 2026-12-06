import type { ReactNode } from "react";
import { Icon, type IconName } from "../foundations/icon.tsx";

/** What an icon on a tile needs. */
export interface IconTileProps {
  /** The icon it bears. */
  readonly name: IconName;
}

/**
 * An icon on a square tile in the soft primary colour, before the title of an item of a kind, as a block of a table.
 *
 * @param props - The icon.
 * @returns The tile, which assistive technologies pass over.
 */
export function IconTile({ name }: IconTileProps): ReactNode {
  return (
    <span className="oq-icon-tile" aria-hidden="true">
      <Icon name={name} />
    </span>
  );
}
