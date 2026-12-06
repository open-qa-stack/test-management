import { IconButton, Kbd } from "@open-qa-stack/ui";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { t } from "../i18n/i18n.ts";
import type { Sending } from "./console-state.ts";

/** What the composer of a session needs. */
export interface ComposerProps {
  /** Where the message the person sends is. */
  readonly saying: Sending;
  /** Whether the session ended: what the person sends then resumes it, for a new turn of its work. */
  readonly ended: boolean;
  /** Sends what the field holds. */
  readonly onSay: (event: FormEvent<HTMLFormElement>) => void;
  /** Hears the keys of the field: Enter sends, as in a conversation. */
  readonly onKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  /** What stands under the field while the session goes on: what the conversation shows, and the fold of its phases. */
  readonly foot?: ReactNode;
}

/**
 * Where the person speaks to the agents, under the thread: a field, and under it the keys that send and its button. While the session goes on, what
 * they send corrects its direction; once it ended, what they send resumes it for a new turn, under the turns before.
 * While a message is on its way nothing else can be sent; a message the instance refused stays in the field, under
 * which the console says why. Under the field, while the session goes on, the agents are said to read the messages
 * between two actions, beside what the conversation shows.
 *
 * @param props - Where the message sent is, whether the session ended, what sends one, and what stands under it.
 * @returns The composer.
 */
export function Composer({ saying, ended, onSay, onKey, foot }: ComposerProps): ReactNode {
  const sending = saying.state === "sending";
  const when = ended ? "ended" : "going";

  return (
    <form className="composer" onSubmit={onSay}>
      <div className="composer-field">
        <label className="sr-only" htmlFor="composer-message">
          {t(`composer.${when}.asks`)}
        </label>
        <textarea
          id="composer-message"
          name="message"
          rows={1}
          disabled={sending}
          placeholder={t(`composer.${when}.placeholder`)}
          onKeyDown={onKey}
          aria-describedby={saying.state === "refused" ? "composer-refused" : undefined}
        />
        <div className="composer-bar">
          <span className="composer-keys" aria-hidden="true">
            <Kbd>⌘</Kbd>
            <Kbd>↵</Kbd>
          </span>
          <IconButton icon="arrow-up" label={t(`composer.${when}.sends`)} primary type="submit" disabled={sending} />
        </div>
      </div>
      {foot !== undefined && (
        <div className="composer-foot">
          <span className="composer-reads">{t("composer.going.reads")}</span>
          {foot}
        </div>
      )}
      {saying.state === "refused" && (
        <p id="composer-refused" className="composer-refused" role="alert">
          {saying.message}
        </p>
      )}
    </form>
  );
}
