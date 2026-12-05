import { useState, type FormEvent, type ReactNode } from "react";
import type { Designation } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { t } from "../i18n/i18n.ts";
import { AgentView } from "./agent-view.tsx";

/** Where the comment of a person on an element of the page of the agents is. */
type Commenting =
  | { readonly kind: "idle"; readonly told?: string }
  | { readonly kind: "designating"; readonly refusal?: string }
  | { readonly kind: "designated"; readonly designation: Designation; readonly sending?: boolean; readonly refusal?: string };

/**
 * What the agents are told of the element a person comments on: their words, then the element as a test finds it, on
 * its page.
 *
 * @param text - What the person says.
 * @param designation - The element, on its page.
 * @returns The message.
 */
export function commentOn(text: string, { page, code }: Designation): string {
  const element = code === undefined ? "an element no locator tells apart" : `the element ${code}`;
  return `${text}\n\nThe person says this of ${element}, on the page ${page.title} (${page.url}) the agents drive.`;
}

/**
 * The page the agents of a session drive, shown live, with what a person comments on an element of it: they designate
 * the element, write what they say of it, and it is sent to the agents as a message, with its locator.
 *
 * @param props - The identifier of the session.
 * @returns The screen of the agents.
 */
export function AgentScreen({ id }: { readonly id: string }): ReactNode {
  const [commenting, setCommenting] = useState<Commenting>({ kind: "idle" });
  const designate = (application: string, generation: number, node: number): void =>
    void api.designateOnScreen(id, application, generation, node).then(
      (designation) => setCommenting({ kind: "designated", designation }),
      (error: ApiError) => setCommenting({ kind: "designating", refusal: error.message }),
    );
  const send =
    (designation: Designation) =>
    (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const text = (event.currentTarget.elements.namedItem("comment") as HTMLTextAreaElement).value.trim();
      if (text === "") return;
      setCommenting({ kind: "designated", designation, sending: true });
      api.say(id, { text: commentOn(text, designation) }).then(
        () => setCommenting({ kind: "idle", told: t("session.screen.comment.sent") }),
        (error: ApiError) => setCommenting({ kind: "designated", designation, refusal: error.message }),
      );
    };
  const cancel = (
    <button type="button" className="btn sm" onClick={() => setCommenting({ kind: "idle" })}>
      {t("session.screen.comment.cancel")}
    </button>
  );
  return (
    <>
      <div className="agent-comment">
        {commenting.kind === "idle" && (
          <>
            <button type="button" className="btn sm" onClick={() => setCommenting({ kind: "designating" })}>
              {t("session.screen.comment.action")}
            </button>
            {commenting.told !== undefined && (
              <p className="small muted" role="status">
                {commenting.told}
              </p>
            )}
          </>
        )}
        {commenting.kind === "designating" && (
          <>
            <p className="small" role="status">
              {commenting.refusal ?? t("session.screen.comment.hint")}
            </p>
            {cancel}
          </>
        )}
        {commenting.kind === "designated" && (
          <form onSubmit={send(commenting.designation)}>
            <p className="small">
              {commenting.designation.code === undefined
                ? t("session.screen.comment.unlocated")
                : t("session.screen.comment.element", { code: commenting.designation.code })}
            </p>
            <div className="config-field">
              <label htmlFor="agent-comment">{t("session.screen.comment.label")}</label>
              <textarea id="agent-comment" name="comment" rows={3} required disabled={commenting.sending === true} />
            </div>
            {commenting.refusal !== undefined && (
              <p className="small" role="alert">
                {commenting.refusal}
              </p>
            )}
            <div className="actions">
              {cancel}
              <button type="submit" className="btn sm primary" disabled={commenting.sending === true}>
                {commenting.sending === true ? t("session.screen.comment.sending") : t("session.screen.comment.send")}
              </button>
            </div>
          </form>
        )}
      </div>
      <AgentView id={id} {...(commenting.kind === "designating" ? { designate } : {})} />
    </>
  );
}
