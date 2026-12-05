import type { FormEvent, ReactNode } from "react";
import type { BrowsedPage, Designation } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { SidePanel } from "../ui/side-panel.tsx";

/** The longest request a person writes, as the instance takes it. */
const MAX_REQUEST = 4000;

/** How a person asks the agents something of a page, which a static rendering of the panel has none of. */
export interface AskControls {
  /** Opens a session that asks what the person wrote, of the page and the element designated. */
  readonly start: (request: string) => void;
}

/** What the panel that asks the agents something of a page is drawn from. */
export interface AskPanelProps {
  /** The link that closes it. */
  readonly close: string;
  /** Where the page is. */
  readonly page: BrowsedPage;
  /** The element the person designated, when they did; the page whole otherwise. */
  readonly designation?: Designation | undefined;
  /** Whether an opening is under way. */
  readonly pending?: boolean;
  /** Why the instance refused the last opening, when it did. */
  readonly refusal?: string | undefined;
  readonly controls?: AskControls;
}

/** What the request is about: the element designated, as a test finds it, or the page. */
function About({ page, designation }: Pick<AskPanelProps, "page" | "designation">): ReactNode {
  if (designation === undefined)
    return (
      <p className="small">
        {t("browser.ask.page")} <code className="mono">{page.url}</code>
      </p>
    );
  if (designation.code === undefined) return <p className="small muted">{t("browser.ask.unlocated")}</p>;
  return (
    <p className="small">
      {t("browser.ask.designated")} <code className="mono">{designation.code}</code>
    </p>
  );
}

/**
 * The panel that asks the agents something of the page of a browser, or of an element designated on it: they are
 * shown the page, the element and what the page shows, and open a session the person follows.
 *
 * @param props - The page, the element designated, and what starts the session.
 * @returns The panel.
 */
export function AskPanel({ close, page, designation, pending, refusal, controls }: AskPanelProps): ReactNode {
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    controls?.start((event.currentTarget.elements.namedItem("request") as HTMLTextAreaElement).value.trim());
  };
  return (
    <SidePanel id="ask-title" title={t("browser.ask.title")} close={close}>
      <p className="small muted">{t("browser.ask.lead")}</p>
      <About page={page} designation={designation} />
      <form className="recording-ask" onSubmit={submit}>
        <label>
          <span className="small muted">{t("browser.ask.request")}</span>
          <textarea name="request" rows={4} required maxLength={MAX_REQUEST} placeholder={t("browser.ask.placeholder")} />
        </label>
        <button type="submit" className="btn primary" disabled={controls === undefined || pending === true}>
          {pending === true ? t("browser.ask.starting") : t("browser.ask.submit")}
        </button>
      </form>
      {refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {refusal}
        </p>
      )}
    </SidePanel>
  );
}
