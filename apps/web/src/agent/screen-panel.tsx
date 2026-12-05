import type { ReactNode } from "react";
import { t } from "../i18n/i18n.ts";
import { Icon } from "../ui/icon.tsx";
import { AgentScreen } from "./agent-screen.tsx";

/** The identifier of the title of the panel, which names it. */
const TITLE_ID = "screen-panel-title";

/**
 * The browser of the agents of a session, shown live in a panel a person opens while it goes on: the whole screen of a
 * phone, a drawer at the right of a wide one. It does not hold the keyboard: the thread and the composer stay in reach
 * behind it, to say something to the agents, and the stop above.
 *
 * @param props - The identifier of the session, and the address that closes the panel.
 * @returns The panel.
 */
export function ScreenPanel({ id, close }: { readonly id: string; readonly close: string }): ReactNode {
  return (
    <section className="look-panel" role="dialog" aria-modal="false" aria-labelledby={TITLE_ID}>
      <header className="look-panel-head">
        <div className="look-panel-titles">
          <h2 id={TITLE_ID} tabIndex={-1}>
            {t("session.screen.title")}
          </h2>
        </div>
        <a className="look-panel-close" href={close} aria-label={t("session.screen.close")}>
          <Icon name="close" size={20} />
        </a>
      </header>
      <AgentScreen id={id} />
    </section>
  );
}
