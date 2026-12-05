import type { ReactNode } from "react";
import { t } from "../i18n/i18n.ts";

/**
 * What cuts a step out of a recording.
 *
 * @param props - The number of the step, what cuts it, and whether a change of the steps is under way.
 * @returns The button.
 */
export function StepCut({ number, cut, pending }: { readonly number: number; readonly cut: (number: number) => void; readonly pending?: boolean }): ReactNode {
  return (
    <button
      type="button"
      className="btn ghost sm"
      disabled={pending === true}
      aria-label={t("browser.recording.cut.label", { number })}
      onClick={() => cut(number)}
    >
      {t("browser.recording.cut.action")}
    </button>
  );
}
