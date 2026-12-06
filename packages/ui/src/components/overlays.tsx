import type { ReactNode, Ref } from "react";
import { IconButton } from "./button.tsx";

/** What a panel or a dialog needs. */
export interface OverlayProps {
  /** Its title. */
  readonly title: ReactNode;
  /** The id of its title, which then names it for assistive technologies. */
  readonly titleId?: string;
  /** What says more under the title. */
  readonly description?: ReactNode;
  /** Its content. */
  readonly children: ReactNode;
  /** Its actions, at the bottom, the primary one last. */
  readonly footer?: ReactNode;
  /** What stands before its title, such as the mark of the agents in a question about their work. */
  readonly leading?: ReactNode;
  /** The words of the button that closes it; none for a question its own buttons answer, which Escape still closes. */
  readonly closeLabel?: string;
  /** Whether hairlines set its head and its actions apart from its content; yes by default, no for a short question. */
  readonly ruled?: boolean;
  /** What closes it. */
  readonly onClose?: () => void;
  /** Whether it is open as the page is drawn; the page opens it as a modal otherwise. */
  readonly open?: boolean;
  /** The element, for the page to open it as a modal and to keep the focus in it. */
  readonly dialogRef?: Ref<HTMLDialogElement>;
}

/**
 * A panel or a dialog: a native dialog, so that the browser keeps the focus in it, closes it on Escape and veils the
 * page under it.
 */
function Overlay({
  kind,
  title,
  titleId,
  description,
  children,
  footer,
  leading,
  closeLabel,
  ruled = true,
  onClose,
  open = false,
  dialogRef,
}: OverlayProps & { readonly kind: "side-panel" | "dialog" }): ReactNode {
  return (
    <dialog
      className={ruled ? `oq-${kind}` : `oq-${kind} oq-overlay-plain`}
      open={open}
      {...(titleId === undefined ? {} : { "aria-labelledby": titleId })}
      {...(dialogRef === undefined ? {} : { ref: dialogRef })}
      {...(onClose === undefined ? {} : { onClose })}
    >
      <header className="oq-overlay-head">
        {leading !== undefined && <span className="oq-overlay-leading">{leading}</span>}
        <div className="oq-overlay-heading">
          <h2 className="oq-overlay-title" {...(titleId === undefined ? {} : { id: titleId })}>
            {title}
          </h2>
          {description !== undefined && <p className="oq-overlay-description">{description}</p>}
        </div>
        {closeLabel !== undefined && <IconButton icon="close" label={closeLabel} {...(onClose === undefined ? {} : { onClick: onClose })} />}
      </header>
      <div className="oq-overlay-body">{children}</div>
      {footer !== undefined && <footer className="oq-overlay-foot">{footer}</footer>}
    </dialog>
  );
}

/**
 * A panel that slides over the right of the page to write or read one thing without leaving the page.
 *
 * @param props - The title, the content, the actions and how it closes.
 * @returns The panel.
 */
export function SidePanel(props: OverlayProps): ReactNode {
  return <Overlay kind="side-panel" {...props} />;
}

/**
 * A dialog at the centre of the page, for a question that must be answered before going on, such as stopping a
 * session.
 *
 * @param props - The title, the content, the actions and how it closes.
 * @returns The dialog.
 */
export function Dialog(props: OverlayProps): ReactNode {
  return <Overlay kind="dialog" {...props} />;
}

/** What a bar of a selection needs. */
export interface SelectionBarProps {
  /** What the selection is, or what is left to do with it. */
  readonly children: ReactNode;
  /** What says more of it, in a lighter text after it. */
  readonly note?: ReactNode;
  /** What can be done with it, the primary action last. */
  readonly actions: ReactNode;
}

/**
 * The bar that stays at the bottom of a page, at its centre, while a selection is made, with what can be done with it.
 *
 * @param props - The words and the actions.
 * @returns The bar.
 */
export function SelectionBar({ children, note, actions }: SelectionBarProps): ReactNode {
  return (
    <div className="oq-selection-bar" role="region" aria-live="polite">
      <span className="oq-selection-text">
        <strong>{children}</strong>
        {note !== undefined && <span className="oq-selection-note"> {note}</span>}
      </span>
      <span className="oq-selection-actions">{actions}</span>
    </div>
  );
}
