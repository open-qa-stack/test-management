import type { FormEvent, ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";
import { IconButton } from "../components/button.tsx";

/** The words of the moves of a browser window, which assistive technologies read and a pointer shows. */
export interface BrowserMoves {
  readonly back: string;
  readonly forward: string;
  readonly reload: string;
}

/** What the window of a browser set in the page needs. */
export interface BrowserWindowProps {
  /** The address of the page shown. */
  readonly address: string;
  /** What the field of the address is, for assistive technologies. */
  readonly addressLabel: string;
  /** What sends the address typed, from the field named `address`; none leaves the field to read only. */
  readonly onAddress?: (event: FormEvent<HTMLFormElement>) => void;
  /** The words of the moves in the history. */
  readonly moves: BrowserMoves;
  readonly onBack?: () => void;
  readonly onForward?: () => void;
  readonly onReload?: () => void;
  /** What stands at the right of the address: opening the page elsewhere, in full screen. */
  readonly actions?: ReactNode;
  /** Whether the moves and the address cannot be used now. */
  readonly disabled?: boolean;
  /** The page, shown live. */
  readonly children: ReactNode;
}

/**
 * The window of a browser set in the page: its moves in the history and its address above the page shown, as a
 * browser draws them.
 *
 * @param props - The address, the moves and what they do, and the page.
 * @returns The window.
 */
export function BrowserWindow({
  address,
  addressLabel,
  onAddress,
  moves,
  onBack,
  onForward,
  onReload,
  actions,
  disabled = false,
  children,
}: BrowserWindowProps): ReactNode {
  return (
    <section className="oq-browser">
      <div className="oq-browser-bar">
        <IconButton icon="chevron-left" label={moves.back} disabled={disabled} {...(onBack === undefined ? {} : { onClick: onBack })} />
        <IconButton icon="chevron-right" label={moves.forward} disabled={disabled} {...(onForward === undefined ? {} : { onClick: onForward })} />
        <IconButton icon="refresh" label={moves.reload} disabled={disabled} {...(onReload === undefined ? {} : { onClick: onReload })} />
        <form className="oq-browser-address" {...(onAddress === undefined ? {} : { onSubmit: onAddress })}>
          <Icon name="lock" size={13} />
          <input key={address} name="address" aria-label={addressLabel} defaultValue={address} readOnly={onAddress === undefined} disabled={disabled} />
        </form>
        {actions}
      </div>
      <div className="oq-browser-page">{children}</div>
    </section>
  );
}
