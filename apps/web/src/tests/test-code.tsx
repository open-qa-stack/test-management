import type { ReactNode } from "react";
import type { PolledState } from "../api/polled-state.ts";
import { t } from "../i18n/i18n.ts";
import { Code } from "../ui/code.tsx";

/**
 * The code of the file of a test, as the repository holds it, among its technical details: a person who does not read
 * code sees its steps first, and unfolds it when they want to.
 *
 * @param props - What the instance told of the text of the file.
 * @returns The code, or why it is not read yet.
 */
export function TestCode({ source }: { readonly source: PolledState<string> }): ReactNode {
  return source.value === undefined ? (
    <p className="small muted" role="status">
      {source.unread ?? t("test.codeReading")}
    </p>
  ) : (
    <Code lines={source.value.trimEnd().split("\n")} className="test-code-lines" />
  );
}
