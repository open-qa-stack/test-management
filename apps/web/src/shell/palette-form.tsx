import type { FormEvent, ReactNode } from "react";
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
 * the agents for it.
 *
 * @param props - The words searched so far.
 * @returns The form.
 */
export function PaletteForm({ words }: { readonly words: string }): ReactNode {
  return (
    <form className="palette-form" role="search" onSubmit={search}>
      <input
        key={words}
        type="search"
        name="words"
        defaultValue={words}
        aria-label={t("shell.palette.words")}
        placeholder={t("shell.palette.placeholder")}
        data-autofocus=""
      />
    </form>
  );
}
