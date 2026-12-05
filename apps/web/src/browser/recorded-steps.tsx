import type { ReactNode } from "react";
import type { RecordedStep } from "@open-qa-stack/domain/sessions";
import { Code } from "../ui/code.tsx";
import { StepMarking, type MarkControls } from "./step-marking.tsx";

/**
 * The steps of a recording, each with its number, the page it was done on and the Playwright code a test writes for it;
 * with what marks its value, once the recording is kept.
 *
 * @param props - The steps, in order, and what marks their values.
 * @returns The list.
 */
export function RecordedSteps({ steps, marking }: { readonly steps: readonly RecordedStep[]; readonly marking?: MarkControls }): ReactNode {
  return (
    <ol className="browser-steps">
      {steps.map((step) => (
        <li key={step.number}>
          <span className="small muted">
            {step.number}. {step.page.title || step.page.url}
          </span>
          {marking !== undefined && <StepMarking step={step} controls={marking} />}
          <Code lines={step.code.split("\n")} className="browser-code" />
        </li>
      ))}
    </ol>
  );
}
