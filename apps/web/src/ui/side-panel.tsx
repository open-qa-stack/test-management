import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";
import { t } from "../i18n/i18n.ts";
import { Icon } from "./icon.tsx";

/** What a side panel is drawn from. */
export interface SidePanelProps {
  /** The identifier of its title, which names the panel. */
  readonly id: string;
  /** What the panel is about. */
  readonly title: string;
  /** A class of its own, for a panel laid out apart, as the sheet of an application; none by default. */
  readonly className?: string;
  /** What the panel is about, under its title, in a line; none by default. */
  readonly hint?: ReactNode;
  /** The link that closes it: the page under it, without the panel. */
  readonly close: string;
  /** What the panel holds. */
  readonly children: ReactNode;
  /** What stays at its foot: what saves, or drops, what the person did in it. */
  readonly footer?: ReactNode;
  /** Whether it stands at the top of the page, at the centre, as the palette does, rather than at its right. */
  readonly centred?: boolean;
}

/** Goes back to the page under the panel when the person presses Escape. */
const leaveTo =
  (close: string) =>
  (event: SyntheticEvent<HTMLDialogElement>): void => {
    event.preventDefault();
    // React hands the cancel of a panel opened inside another to the outer one too: only the panel cancelled leaves.
    if (event.target === event.currentTarget) window.location.hash = close;
  };

/**
 * A secondary task of a page in a panel of its own — what adds or changes a part of what the page shows —: the whole
 * screen of a phone, a panel at the right of a wide one. It is a modal dialog of the browser, which holds the focus
 * and leaves the page under it out of reach; Escape and its cross close it, and the page under it stays as it was.
 *
 * @param props - Its title, the link that closes it, what it holds and its foot.
 * @returns The panel.
 */
export function SidePanel({ id, title, className, hint, close, children, footer, centred = false }: SidePanelProps): ReactNode {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current?.open === false) {
      dialog.current.showModal();
      // A panel opened at once inside this one opened first: shown again, it comes back above.
      for (const inner of dialog.current.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
        inner.close();
        inner.showModal();
      }
      // A panel whose field is meant to be typed in at once, as the palette is, gives it the focus the dialog took.
      dialog.current.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
  }, []);
  return (
    <dialog
      ref={dialog}
      className={["side-panel", centred ? "centred" : undefined, className].filter((name) => name !== undefined).join(" ")}
      aria-labelledby={id}
      onCancel={leaveTo(close)}
    >
      <header className="side-panel-head">
        <div className="side-panel-title">
          <h2 id={id}>{title}</h2>
          {hint !== undefined && <p className="side-panel-hint">{hint}</p>}
        </div>
        <a className="side-panel-close" href={close} aria-label={t("panel.close")}>
          <Icon name="close" size={20} />
        </a>
      </header>
      <div className="side-panel-body">{children}</div>
      {footer !== undefined && <div className="side-panel-foot">{footer}</div>}
    </dialog>
  );
}
