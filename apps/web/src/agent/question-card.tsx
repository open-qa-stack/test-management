import type { FormEventHandler, ReactNode } from "react";
import type { QuestionStep, Speaker } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { identityOf } from "./agents.ts";
import { SpeakerMark } from "./speaker-mark.tsx";

/** The name of an agent that asks: its name when the console knows the agent, its role as written otherwise. */
function askerOf(role: string): string {
  return ["planner", "writer"].includes(role) ? identityOf(role as Speaker).name : role;
}

/**
 * A question an agent asked rather than guess: who asks, what, and the answers it proposes; then the answer and who
 * gave it, or, while it waits, the answers as buttons that send one to the agents, the first it proposes in the primary
 * blue, the whole card framed in that blue until it is answered.
 *
 * @param props - The step of the question, and what sends an answer, while the session goes on.
 * @returns The card.
 */
export function QuestionCard({ step, onSay }: { readonly step: QuestionStep; readonly onSay?: FormEventHandler<HTMLFormElement> }): ReactNode {
  const { answer } = step;
  return (
    <section className={answer === undefined ? "result-card question waiting" : "result-card question"}>
      <header>
        <div className="lead">
          {step.role === "planner" || step.role === "writer" ? (
            <SpeakerMark speaker={step.role} active={answer === undefined} />
          ) : (
            <span className={answer === undefined ? "act-state warn" : "act-state ok"} aria-hidden="true" />
          )}
          <b>{t("question.asks", { name: askerOf(step.role) })}</b>
        </div>
        <span className="turn-at">{step.at}</span>
      </header>
      <p className="question-text">{step.question}</p>
      {answer === undefined ? (
        <>
          {onSay !== undefined && step.choices.length > 0 && (
            <div className="question-choices">
              {step.choices.map((choice, rank) => (
                <form key={choice} onSubmit={onSay}>
                  <input type="hidden" name="message" value={choice} />
                  <button type="submit" className={rank === 0 ? "btn sm primary" : "btn sm"}>
                    {choice}
                  </button>
                </form>
              ))}
            </div>
          )}
          {onSay === undefined && step.choices.length > 0 && <p className="small muted">{step.choices.join(" · ")}</p>}
          <p className="small muted" role="status">
            {t("question.waiting")}
          </p>
        </>
      ) : (
        <p className="question-answer">
          <b>{t(answer.by === "person" ? "question.byPerson" : "question.byArbiter")}</b> {answer.text}
        </p>
      )}
    </section>
  );
}
