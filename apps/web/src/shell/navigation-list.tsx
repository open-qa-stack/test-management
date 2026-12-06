import type { ReactNode } from "react";
import type { Route } from "../routing/route.ts";
import { t } from "../i18n/i18n.ts";
import { countOf, NAVIGATION, type MenuCounts } from "./navigation.ts";
import { NavigationItem } from "./navigation-item.tsx";

/** What the navigation is drawn from. */
export interface NavigationListProps {
  /** Where the console is, which tells the entry to mark. */
  readonly route: Route;
  /** What the menu counts beside its entries, once the instance told it. */
  readonly counts?: MenuCounts | undefined;
}

/**
 * The navigation: the entries of each group under its heading.
 *
 * @param props - Where the console is and what the menu counts.
 * @returns The navigation.
 */
export function NavigationList({ route, counts }: NavigationListProps): ReactNode {
  return (
    <nav className="nav" aria-label={t("shell.navigation")}>
      {NAVIGATION.map((group) => (
        <div key={group.key} className="nav-group">
          <div className="grp">{t(`shell.groups.${group.key}`)}</div>
          {group.entries.map((entry) => (
            <NavigationItem key={entry.key} entry={entry} route={route} count={countOf(entry.key, counts)} />
          ))}
        </div>
      ))}
    </nav>
  );
}
