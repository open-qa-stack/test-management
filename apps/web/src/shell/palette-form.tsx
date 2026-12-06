import type { FormEvent, ReactNode } from "react";
import { Icon, Kbd } from "@open-qa-stack/ui";
import { t } from "../i18n/i18n.ts";
import { hrefTo, parseRoute } from "../routing/route.ts";
import { HOME_PATH } from "./navigation.ts";
import { paletteWords, withPalette } from "./palette.ts";

/**
 * Searches the words of the field of the palette: the address keeps them, and the palette shows what they find. Words
 * searched already, sent again, are a request to the agents, which their entry opens written.
 *
 * @param event - The submission of the form.
 */
function search(event: FormEvent<HTMLFormElement>): void {
  event.preventDefault();
  const words = (event.currentTarget.elements.namedItem("words") as HTMLInputElement).value.trim();
  const route = parseRoute(window.location.hash);
  window.location.hash = words !== "" && words === paletteWords(route) ? hrefTo(HOME_PATH, { request: words }) : withPalette(route, true, words);
}

/**
 * The field of the palette, which has the focus as it opens: Enter searches what it holds, and, once searched, asks
 * the agents for it. From a tablet, the key that closes it stands at its end, a way out to press.
 *
 * @param props - The words searched so far, and the address that closes the palette.
 * @returns The form.
 */
export function PaletteForm({ words, close }: { readonly words: string; readonly close: string }): ReactNode {
  return (
    <form className="palette-form" role="search" onSubmit={search}>
      <Icon name="search" size={20} />
      <input
        key={words}
        type="search"
        name="words"
        defaultValue={words}
        aria-label={t("shell.palette.words")}
        placeholder={t("shell.palette.placeholder")}
        data-autofocus=""
      />
      <a className="palette-escape" href={close} aria-label={t("panel.close")}>
        <Kbd>{t("shell.palette.escape")}</Kbd>
      </a>
    </form>
  );
}

/**
 * The keys of the palette, at its foot from a tablet: Enter searches, then asks the agents; Escape closes.
 *
 * @returns The keys.
 */
export function PaletteKeys(): ReactNode {
  return (
    <p className="palette-keys">
      <span>
        <Kbd>↵</Kbd> {t("shell.palette.keys.search")}
      </span>
      <span>
        <Kbd>↵</Kbd> <Kbd>↵</Kbd> {t("shell.palette.keys.ask")}
      </span>
      <span>
        <Kbd>{t("shell.palette.escape")}</Kbd> {t("shell.palette.keys.close")}
      </span>
    </p>
  );
}
