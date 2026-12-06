import { Button, Dialog, Mark } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { Stopping } from "./console-state.ts";
import { t } from "../i18n/i18n.ts";
import { STOP_CANCEL_ID } from "./stop-request.ts";

/** What the confirmation of a stop needs. */
export interface StopConfirmationProps {
  /** Where the request to stop is. */
  readonly stopping: Stopping;
  /** The address of the session without the confirmation. */
  readonly cancel: string;
  /** Asks the instance to stop the session. */
  readonly onStop: () => void;
}

/**
 * Opens the dialog over the page once it is in the document, so that the rest of the page cannot be reached.
 *
 * @param dialog - The dialog, or null once it left the document.
 */
function openModal(dialog: HTMLDialogElement | null): void {
  if (dialog?.open === false) dialog.showModal();
}

/**
 * What stands between a person and the stop of a session: a dialog over the page, led by the mark of the agents at
 * work, which says what stopping does, then the way out and the button that stops. It opens from the bar of the
 * session, by an address, so that one press never stops anything, and Escape leaves it as the way out does; while
 * the request is on its way the button cannot be pressed again, and a request the instance refused is told under
 * what stopping does, the button free to ask again.
 *
 * @param props - Where the request is, the way out, and what stops.
 * @returns The confirmation.
 */
export function StopConfirmation({ stopping, cancel, onStop }: StopConfirmationProps): ReactNode {
  return (
    <Dialog
      dialogRef={openModal}
      ruled={false}
      leading={<Mark state="busy" />}
      title={t("stop.title")}
      titleId="session-stop-title"
      onClose={() => {
        window.location.hash = cancel;
      }}
      footer={
        <>
          <Button id={STOP_CANCEL_ID} href={cancel}>
            {t("stop.cancel")}
          </Button>
          <Button variant="danger" onClick={onStop} disabled={stopping.state === "sending"}>
            {t("stop.confirm")}
          </Button>
        </>
      }
    >
      <p className="session-stop-note">{t("stop.note")}</p>
      {stopping.state === "refused" && (
        <p className="session-stop-refused" role="alert">
          {stopping.message}
        </p>
      )}
    </Dialog>
  );
}
