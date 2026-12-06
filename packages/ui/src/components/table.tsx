import type { ReactNode } from "react";

/** A column of a table. */
export interface TableColumn {
  readonly label: ReactNode;
  /** Whether its cells keep to one line, the column as wide as what they hold; the others share what is left. */
  readonly fit?: boolean;
}

/** A line of a table. */
export interface TableLine {
  /** What tells it from the others. */
  readonly key: string;
  /** Its cells, one a column, in their order. */
  readonly cells: readonly ReactNode[];
  /** Where it leads, as a whole, from its first cell. */
  readonly href?: string;
  /** Whether it is the line opened beside the table. */
  readonly current?: boolean;
}

/** What a table needs. */
export interface TableProps {
  /** What it lists, for assistive technologies. */
  readonly label: string;
  readonly columns: readonly TableColumn[];
  readonly lines: readonly TableLine[];
}

/**
 * A table on a card: the names of its columns in small, then a line an item, parted by a hairline. A line that leads
 * somewhere is a link as a whole, from its first cell. A phone reads each line as a card, its cells one under the other.
 *
 * @param props - What it lists, its columns and its lines.
 * @returns The table.
 */
export function Table({ label, columns, lines }: TableProps): ReactNode {
  const fit = (rank: number): string | undefined => (columns[rank]?.fit === true ? "oq-table-fit" : undefined);
  return (
    <div className="oq-table-frame">
      <table className="oq-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column, rank) => (
              <th key={rank} scope="col" className={fit(rank)}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ key, cells, href, current = false }) => (
            <tr key={key} className={href === undefined ? undefined : "oq-table-link"}>
              {cells.map((cell, rank) => (
                <td key={rank} className={fit(rank)}>
                  {rank === 0 && href !== undefined ? (
                    <a href={href} {...(current ? { "aria-current": "true" } : {})}>
                      {cell}
                    </a>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
