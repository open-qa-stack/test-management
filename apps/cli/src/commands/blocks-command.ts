import { ExitCode, type BlockCatalog, type ExitCodeValue } from "@open-qa-stack/domain";
import { blockAnomalyLine, blockLines } from "../output/block-lines.ts";
import type { Asked } from "./asked.ts";
import { print } from "./print.ts";

/**
 * `oqas blocks`: tells the blocks of the test repository — each with its signature, its title, its description and the
 * tests and journeys that use it — then what keeps some apart.
 *
 * @param catalog - The catalogue of the blocks.
 * @param printing - The options of the command and its outputs.
 */
export function blocked(catalog: BlockCatalog, printing: Pick<Asked<"blocks">, "options" | "io">): ExitCodeValue {
  const { items, anomalies } = catalog;
  const lines =
    items.length === 0 && anomalies.length === 0
      ? ["The test repository has no block."]
      : [...items.flatMap(blockLines), ...(anomalies.length === 0 ? [] : ["Kept apart:", ...anomalies.map((anomaly) => `  ${blockAnomalyLine(anomaly)}`)])];
  print(printing, lines.join("\n"), catalog);
  return ExitCode.passed;
}
