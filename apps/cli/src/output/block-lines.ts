import type { Block, BlockAnomaly } from "@open-qa-stack/domain";

/**
 * @param block - A block of the catalogue.
 * @returns The line that names it, with its signature and its title, then its description, the blocks it needs before it, what uses it and how it last ended.
 */
export function blockLines({ application, name, title, inputs, output, description, path, usedBy, requires, state }: Block): string[] {
  const signature = `${name}(${inputs.map((input) => `${input.name}: ${input.type}`).join(", ")})${output === undefined ? "" : `: ${output}`}`;
  const used = [
    ...(usedBy.tests.length === 0 ? [] : [`${usedBy.tests.length} ${usedBy.tests.length === 1 ? "test" : "tests"}`]),
    ...(usedBy.journeys.length === 0 ? [] : [`${usedBy.journeys.length} ${usedBy.journeys.length === 1 ? "journey" : "journeys"}`]),
  ];
  return [
    `${application}  ${signature}  "${title}"  ${path}`,
    ...(description === undefined ? [] : [`  ${description}`]),
    ...(requires === undefined
      ? []
      : [`  needs before it ${requires.map((needed) => `${needed.application}/${needed.name}, which gives ${needed.input}`).join("; ")}`]),
    `  used by ${used.length === 0 ? "nothing" : used.join(" and ")}`,
    `  ${state === undefined ? "never run" : `last ${state.result} in execution ${state.execution} at ${state.ranAt}`}`,
  ];
}

/**
 * @param anomaly - What the catalogue keeps apart.
 * @returns The line that tells it.
 */
export function blockAnomalyLine(anomaly: BlockAnomaly): string {
  switch (anomaly.kind) {
    case "not_a_step":
      return `${anomaly.path}: ${anomaly.name} does not return its step, test.step with a written title: it is no block.`;
    case "duplicate_title":
      return `${anomaly.path}: ${anomaly.name} has the title "${anomaly.title}" another block has: results cannot tell them apart.`;
    case "duplicate_id":
      return `${anomaly.path}: ${anomaly.name} bears the identifier @oqas-id ${anomaly.id} another block bears: it names neither.`;
    case "imports_test":
      return `${anomaly.path}: imports the file of tests ${anomaly.imported}: a block is composed by tests, never the reverse.`;
    case "unreadable":
      return `${anomaly.path}: a syntax error keeps it from being read.`;
  }
}
