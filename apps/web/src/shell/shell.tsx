import type { ReactNode } from "react";
import type { Project } from "@open-qa-stack/domain/sessions";
import { hrefTo, type Route } from "../routing/route.ts";
import { t } from "../i18n/i18n.ts";
import { Icon, Kbd } from "@open-qa-stack/ui";
import { AgentsMark, agentsText } from "./agents-mark.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { HOME_PATH, type MenuCounts } from "./navigation.ts";
import { NavigationList } from "./navigation-list.tsx";
import { NavigationTabs } from "./navigation-tabs.tsx";
import { isPaletteOpen, paletteWords, withPalette } from "./palette.ts";
import { PaletteForm, PaletteKeys } from "./palette-form.tsx";
import { PaletteResults } from "./palette-results.tsx";
import { isShortcutsOpen, withShortcuts } from "./shortcuts-help.ts";
import { ShortcutsList } from "./shortcuts-list.tsx";

/** The menu of a wide screen, which the person folds to its icons and unfolds. */
export interface ShellMenu {
  /** Whether it shows its icons alone. */
  readonly folded: boolean;
  /** Folds or unfolds it. */
  readonly toggle: () => void;
}

/** What the shell frames. */
export interface ShellProps {
  /** Where the console is, which tells the entry of the navigation to mark. */
  readonly route: Route;
  /** The project of the instance, once the API described it. */
  readonly project?: Project;
  /** Whether the instance could not be reached when last called. */
  readonly unreachable?: boolean;
  /** The menu of a wide screen, unfolded and without a way to fold it when none is given. */
  readonly menu?: ShellMenu;
  /** Whether the page takes the whole window, without the navigation, as a trace does. */
  readonly bare?: boolean;
  /** What the menu counts beside its entries, once the instance told it. */
  readonly counts?: MenuCounts;
  /** How many sessions of the agents are at work, which the mark of the console tells; none when not given. */
  readonly busy?: number;
  /** The page shown in the main area. */
  readonly children?: ReactNode;
}

/**
 * The frame of every screen: a band when the instance cannot be reached, the navigation and the page. The mark of the
 * console, at the head of both, tells whether its agents are at work; over the menu it heads the name of the project
 * and says in words what the agents are at. On a phone a bar
 * at the top names the project beside the mark of the console, and on a screen of the navigation — not one under it,
 * which leads back to it — tabs at the bottom open the screens a person goes back to all day, and the screen that
 * lists the others. From a tablet the navigation is a menu at the left of the
 * page, under the mark: a button folds it to its icons, one under it opens the palette that searches a screen or asks
 * the agents, as ⌘K does, and one at its foot opens the help of the shortcuts, as `?` does, each in a panel its
 * address keeps. A page that takes the whole window, as a trace does, has no navigation: it
 * leads back by itself. A project that has no name yet is not named.
 *
 * @param props - The route, the project and the page to frame.
 * @returns The shell.
 */
export function Shell({ route, project, unreachable = false, menu, bare = false, counts, busy = 0, children }: ShellProps): ReactNode {
  const folded = menu?.folded === true;
  const name = project?.name;
  const brand = (
    <a className="brand" href={hrefTo(HOME_PATH)}>
      <AgentsMark busy={busy} />
      <span>Open QA Stack</span>
    </a>
  );
  // Over the menu, the mark heads the project it works on, and says in words what the agents are at.
  const head = (
    <a className="side-project" href={hrefTo(HOME_PATH)}>
      <AgentsMark busy={busy} told />
      <span className="side-project-text">
        <b>{name ?? "Open QA Stack"}</b>
        <small className={busy === 0 ? undefined : "busy"}>{agentsText(busy)}</small>
      </span>
      <span className="side-project-sort">
        <Icon name="sort" />
      </span>
    </a>
  );
  const band = unreachable && (
    <div className="env" role="alert">
      ● {t("shell.offline")} <span className="n">{t("shell.offlineDetail")}</span>
    </div>
  );
  if (bare) {
    return (
      <div className="shell bare">
        {band}
        <main className="shell-page">{children}</main>
      </div>
    );
  }
  return (
    <div className={folded ? "shell folded" : "shell"}>
      {band}
      <header className="top">
        {brand}
        <span className="top-project">{name}</span>
      </header>
      <aside id="shell-sidebar" className="shell-sidebar">
        <div className="side-head">{head}</div>
        <a className="side-search" href={withPalette(route, true)} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
          <Icon name="search" />
          <span className="nav-label">{t("shell.palette.open")}</span>
          <Kbd>⌘K</Kbd>
        </a>
        <NavigationList route={route} counts={counts} />
        <div className="side-foot">
          <a className="side-help" href={withShortcuts(route, true)} aria-haspopup="dialog" aria-keyshortcuts="?" title={t("shortcuts.title")}>
            <Icon name="help" />
            <span className="nav-label">{t("shortcuts.title")}</span>
            <Kbd>?</Kbd>
          </a>
          {menu !== undefined && (
            <button
              type="button"
              className="menu-toggle"
              aria-controls="shell-sidebar"
              aria-expanded={!folded}
              aria-label={t(folded ? "shell.unfold" : "shell.fold")}
              title={t(folded ? "shell.unfold" : "shell.fold")}
              onClick={menu.toggle}
            >
              <Icon name="collapse" />
            </button>
          )}
        </div>
      </aside>
      <main className="shell-page">{children}</main>
      {route.path.length <= 1 && <NavigationTabs route={route} counts={counts} />}
      {isPaletteOpen(route) && (
        <SidePanel id="shell-palette" title={t("shell.palette.title")} close={withPalette(route, false)} footer={<PaletteKeys />} centred>
          <PaletteForm words={paletteWords(route)} close={withPalette(route, false)} />
          <PaletteResults words={paletteWords(route)} />
        </SidePanel>
      )}
      {isShortcutsOpen(route) && (
        <SidePanel id="shell-shortcuts" title={t("shortcuts.title")} close={withShortcuts(route, false)} centred>
          <ShortcutsList />
        </SidePanel>
      )}
    </div>
  );
}
