import type { InputSource, JourneyReading, LinkPassage, PassedLink } from "@open-qa-stack/domain";

/** How a block or a relay ended, as a line tells it. */
const passed = (passage: LinkPassage | undefined): string =>
  passage === undefined ? "" : `  ${passage.state === "not_run" ? "not run" : `${passage.state} in ${passage.duration} ms`}`;

/** Where the value of an input comes from, as a line tells it. */
const sourceOf = (source: InputSource): string => ("block" in source ? `block ${source.block}` : "data" in source ? source.data : source.value);

/** The lines of a block or a relay of a journey. */
function linkLines(link: PassedLink): string[] {
  if (link.kind === "relay") return [`  relay ${link.from} → ${link.to}${passed(link.passage)}`];
  const inputs = link.inputs.map(({ name, source }) => `${name} ← ${sourceOf(source)}`);
  return [
    `  ${link.number}. ${link.application}  ${link.name}  "${link.title}"${passed(link.passage)}`,
    ...(inputs.length === 0 ? [] : [`     ${inputs.join(", ")}`]),
    ...(link.outputs.length === 0 ? [] : [`     → ${link.outputs.join(", ")}`]),
  ];
}

/**
 * @param journey - A journey across applications, with its latest passage.
 * @returns The lines that tell it: its path and its latest passage, its blocks and its relays in order, then the applications it goes through.
 */
export function journeyLines({ path, chain, passage, applications, unreadable }: JourneyReading): string[] {
  const last =
    passage === undefined
      ? "never run"
      : `last ${passage.status} in execution ${passage.execution} at ${passage.ranAt}${passage.environment === undefined ? "" : ` on ${passage.environment}`}`;
  return [
    `${path}  ${last}`,
    ...(unreadable === true ? ["  a syntax error keeps it from being read."] : chain.length === 0 ? ["  it calls no block."] : chain.flatMap(linkLines)),
    ...applications.map(({ id, name, addresses }) => `  ${id} (${name})${addresses.map(({ environment, url }) => `  ${environment} ${url}`).join("")}`),
  ];
}
