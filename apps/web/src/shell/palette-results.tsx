import type { ReactNode } from "react";
import { Icon, Kbd } from "@open-qa-stack/ui";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { HOME_PATH, NAVIGATION } from "./navigation.ts";

/** Whether a label holds every word searched, case and accents aside. */
function holds(label: string, words: string): boolean {
  const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return plain(words)
    .split(/\s+/)
    .filter((word) => word !== "")
    .every((word) => plain(label).includes(word));
}

/**
 * What the palette finds for its words: a request to the agents, first, as soon as words are written; then the screens
 * whose name holds them, every screen while nothing is written, each with its icon.
 *
 * @param props - The words searched.
 * @returns The results.
 */
export function PaletteResults({ words }: { readonly words: string }): ReactNode {
  const asked = words.trim();
  const screens = NAVIGATION.flatMap((group) => group.entries).filter((entry) => holds(t(`shell.entries.${entry.key}`), asked));
  return (
    <div className="palette-results">
      {asked !== "" && <h3 className="grp">{t("shell.palette.ask")}</h3>}
      {asked !== "" && (
        <a className="palette-result palette-ask" href={hrefTo(HOME_PATH, { request: asked })}>
          <span className="palette-icon">
            <Icon name="agent" />
          </span>
          <span className="palette-text">
            <b>{t("shell.palette.asked", { words: asked })}</b>
            <span className="small muted">{t("shell.palette.askedNote")}</span>
          </span>
          <Kbd>↵</Kbd>
        </a>
      )}
      <h3 className="grp">{t("shell.palette.screens")}</h3>
      {screens.length === 0 && <p className="small muted palette-none">{t("shell.palette.none")}</p>}
      {screens.map((entry) => (
        <a key={entry.key} className="palette-result" href={hrefTo(entry.path)}>
          <span className="palette-icon">
            <Icon name={entry.icon} />
          </span>
          <span className="palette-text">
            <b>{t(`shell.entries.${entry.key}`)}</b>
          </span>
        </a>
      ))}
    </div>
  );
}
