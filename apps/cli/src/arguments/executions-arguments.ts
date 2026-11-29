import { FAILURE_QUALIFICATIONS, type FailureQualification } from "@open-qa-stack/domain";
import type { Command } from "./command.ts";

/**
 * What `oqas executions` asks for, or why it is refused: a page of them, one, or the qualification of a failure of
 * one, and nothing of a session.
 */
export function executionsOf(words: readonly string[], ofASession: boolean): Command | string {
  const [action, execution, ...rest] = words;
  if (ofASession) return "oqas executions acts on the executions of tests: it takes no --brief, --environment nor --follow.";
  if (action === undefined) return { name: "executions", action: "list" };
  if (action === "qualify") return qualifyOf(execution, rest);
  if (action !== "show" || execution === undefined || rest.length > 0)
    return "oqas executions takes nothing, to list them, show then an execution, or qualify then a failure of one.";
  return { name: "executions", action, execution };
}

/** What `oqas executions qualify` asks for: an execution, a failed test by its path and its title, a qualification, and why. */
function qualifyOf(execution: string | undefined, [path, title, qualification, ...why]: readonly string[]): Command | string {
  const known = FAILURE_QUALIFICATIONS.find((candidate) => candidate === qualification);
  if (execution === undefined || path === undefined || title === undefined || known === undefined)
    return `oqas executions qualify takes an execution, the path and the title of a failed test, a qualification — ${FAILURE_QUALIFICATIONS.join(", ")} — and why, if you say it.`;
  const comment = why.join(" ").trim();
  return {
    name: "executions",
    action: "qualify",
    execution,
    path,
    title,
    qualification: known as FailureQualification,
    ...(comment === "" ? {} : { comment }),
  };
}
