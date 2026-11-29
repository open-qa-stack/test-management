import { ExitCode, type ExitCodeValue } from "@open-qa-stack/domain";
import { CharterRules, type Configuration } from "@open-qa-stack/engine";
import type { Asked } from "./asked.ts";
import { print } from "./print.ts";

/**
 * `oqas charter`: tells the rules of the test charter the designer and the reviewer apply — each rule of the harness,
 * applied or set aside with why, then the rules of the team — as the configuration in force sets them.
 */
export async function chartered({
  configuration,
  options,
  io,
}: Omit<Asked<"charter">, "sessions" | "command"> & { configuration: Configuration }): Promise<ExitCodeValue> {
  const charter = (await configuration.view()).revision?.document.charter;
  const aside = new Map((charter?.disable ?? []).map(({ rule, reason }) => [rule, reason]));
  const rules = new CharterRules().list().map((rule) => ({ ...rule, ...(aside.has(rule.id) ? { setAside: aside.get(rule.id)! } : {}) }));
  const added = charter?.add ?? [];
  const lines = [
    ...rules.map(({ id, statement, setAside }) => `${id}  ${setAside === undefined ? "applied" : `set aside: ${setAside}`}  ${statement}`),
    ...added.map(({ id, statement }) => `${id}  of the team  ${statement}`),
  ];
  print({ options, io }, lines.join("\n"), { rules, added });
  return ExitCode.passed;
}
