/**
 * What git said when it refused a command, in one line.
 *
 * @param error - What the command threw.
 * @returns The first line of what git wrote on its error output, else of the error.
 */
export function gitRefusal(error: unknown): string {
  const said = (error as { readonly stderr?: unknown }).stderr;
  const text = typeof said === "string" && said.trim() !== "" ? said : String(error);
  return text.trim().split("\n")[0]!;
}
