import type { Block } from "./block.ts";
import type { Journey } from "./journey.ts";

/**
 * A block another block needs to have run before it: one whose output a test or a journey gives to one of its inputs.
 * What a block needs comes in by its inputs: no other declaration is read.
 */
export interface BlockRequirement extends Pick<Block, "application" | "name" | "title" | "path"> {
  /** The input of the block it is given to. */
  readonly input: string;
  /** The name what the block before gave back is bound to. */
  readonly data: string;
}

/**
 * What each block needs before it, from the chains of the tests and the journeys that call it: for each of its inputs, the
 * block before whose output is given to it.
 *
 * @param chains - The chains of the files of tests and of journeys, as their code calls the blocks.
 * @returns The requirements of each block that has some, by `<path>#<name>`, in the order they are first read, each once.
 */
export function blockRequirements(chains: readonly Pick<Journey, "chain">[]): Map<string, BlockRequirement[]> {
  const requirements = new Map<string, BlockRequirement[]>();
  for (const { chain } of chains)
    for (const link of chain) {
      if (link.kind !== "block") continue;
      for (const { name: input, source } of link.inputs) {
        if (!("block" in source)) continue;
        // The source of an input names a block before it, which the same chain numbers.
        const before = chain.find((other) => other.kind === "block" && other.number === source.block) as Extract<typeof link, { kind: "block" }>;
        const key = `${link.path}#${link.name}`;
        const known = requirements.get(key) ?? [];
        if (known.some((other) => other.path === before.path && other.name === before.name && other.input === input)) continue;
        const { application, name, title, path } = before;
        requirements.set(key, [...known, { application, name, title, path, input, data: source.data }]);
      }
    }
  return requirements;
}
