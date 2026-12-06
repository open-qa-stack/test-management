import type { ReactNode } from "react";
import { Count, Icon } from "@open-qa-stack/ui";
import { hrefTo, type Route } from "../routing/route.ts";
import { t } from "../i18n/i18n.ts";
import { isAt, type EntryCount, type NavigationEntry } from "./navigation.ts";

/** What an entry of the navigation is drawn from. */
export interface NavigationItemProps {
  /** The entry. */
  readonly entry: NavigationEntry;
  /** Where the console is, which tells whether the entry is marked. */
  readonly route: Route;
  /** How many things wait behind it, in the tone of what they are; nothing is shown for none. */
  readonly count?: EntryCount | undefined;
}

/**
 * How many things wait behind an entry, in the tone of what they are, named for a screen reader by what it counts.
 *
 * @param props - The entry and its count.
 * @returns The count; nothing for none.
 */
export function EntryCountOf({ entry, count }: { readonly entry: NavigationEntry; readonly count?: EntryCount | undefined }): ReactNode {
  if (count === undefined || count.value === 0) return null;
  return <Count value={count.value} tone={count.tone} label={t(`shell.counts.${entry.key === "review" ? "review" : "tests"}`, { count: count.value })} />;
}

/**
 * An entry of the navigation: a link, marked when the console is under it, with how many things wait behind it.
 *
 * @param props - The entry, where the console is, and its count.
 * @returns The entry.
 */
export function NavigationItem({ entry, route, count }: NavigationItemProps): ReactNode {
  const active = isAt(route, entry);
  return (
    <a href={hrefTo(entry.path)} className={active ? "on" : undefined} aria-current={active ? "page" : undefined}>
      <Icon name={entry.icon} />
      <span className="nav-label">{t(`shell.entries.${entry.key}`)}</span>
      <EntryCountOf entry={entry} count={count} />
    </a>
  );
}
