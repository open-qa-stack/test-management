import type { ReactNode } from "react";
import type { RecordedStep } from "@open-qa-stack/domain/sessions";
import { Code } from "../ui/code.tsx";

/**
 * The steps of a recording, each with its number, the page it was done on and the Playwright code a test writes for it.
 *
 * @param props - The steps, in order.
 * @returns The list.
 */
export function RecordedSteps({ steps }: { readonly steps: readonly RecordedStep[] }): ReactNode {
  return (
    <ol className="browser-steps">
      {steps.map(({ number, page, code }) => (
        <li key={number}>
          <span className="small muted">
            {number}. {page.title || page.url}
          </span>
          <Code lines={code.split("\n")} className="browser-code" />
        </li>
      ))}
    </ol>
  );
}
