import { Status } from "@open-qa-stack/ui";
import type { FormEvent, ReactNode } from "react";
import type { RecordedStep, StepMark } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";

/** The name of a variable a secret is read from, as the instance takes it. */
const VARIABLE = "[A-Z][A-Z0-9_]{0,63}";

/** How a person marks the value of a step of a recording, which a static rendering of the screen has none of. */
export interface MarkControls {
  /** Marks the value of the step of the number; without a mark, takes its mark away. */
  readonly mark: (number: number, mark?: StepMark) => void;
  /** Cuts the step of the number out of the recording; none where steps are not cut. */
  readonly cut?: (number: number) => void;
  /** Whether a mark is under way. */
  readonly pending?: boolean;
}

/**
 * What a person does with the value of a step: keep it as data the tests vary, or make it a secret a variable gives,
 * which the recording then forgets. A step that gives no value has nothing to mark.
 *
 * @param props - The step, and what marks it.
 * @returns The mark of the step and what changes it; nothing for a step that gives no value.
 */
export function StepMarking({ step, controls }: { readonly step: RecordedStep; readonly controls: MarkControls }): ReactNode {
  const { number, kind, value, mark } = step;
  if (kind !== "fill" && kind !== "type" && kind !== "select") return null;
  if (mark?.kind === "secret") return <Status tone="outline">{t("browser.recording.marks.secret", { variable: mark.variable })}</Status>;
  const disabled = controls.pending === true;
  if (mark?.kind === "varied")
    return (
      <span className="step-marking">
        <Status tone="info">{t("browser.recording.marks.varied")}</Status>
        <button type="button" className="btn sm" disabled={disabled} onClick={() => controls.mark(number)}>
          {t("browser.recording.marks.unvary")}
        </button>
      </span>
    );
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const variable = (event.currentTarget.elements.namedItem("variable") as HTMLInputElement).value.trim();
    controls.mark(number, { kind: "secret", variable });
  };
  return (
    <span className="step-marking">
      {value !== undefined && (
        <button type="button" className="btn sm" disabled={disabled} onClick={() => controls.mark(number, { kind: "varied" })}>
          {t("browser.recording.marks.vary")}
        </button>
      )}
      {kind !== "select" && (
        <form onSubmit={submit}>
          <input
            name="variable"
            required
            pattern={VARIABLE}
            aria-label={t("browser.recording.marks.variable")}
            title={t("browser.recording.marks.variableHint")}
            placeholder="SHOP_PASSWORD"
          />
          <button type="submit" className="btn sm" disabled={disabled}>
            {t("browser.recording.marks.makeSecret")}
          </button>
        </form>
      )}
    </span>
  );
}
