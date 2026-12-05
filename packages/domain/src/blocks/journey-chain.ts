import type { Block } from "./block.ts";
import { importedBlocks } from "./imported-blocks.ts";
import type { CalledArgument, ChainedBlock, ChainedRelay, InputSource, Journey, JourneyCode, JourneyData, WrittenExpression } from "./journey.ts";

/** What the chain of a journey reads of a block. */
export type ChainableBlock = Pick<Block, "path" | "application" | "name" | "title" | "inputs">;

/** Where the value of an expression comes from: a block before, when its root is bound to what that block gave back. */
function sourceOf({ expression, root }: WrittenExpression, bound: ReadonlyMap<string, number>): InputSource {
  if (root === undefined) return { value: expression };
  const block = bound.get(root);
  return block === undefined ? { data: expression } : { block, data: root };
}

/**
 * The inputs a call gives a block, each with where its value comes from.
 *
 * @remarks
 * An argument is matched with the parameter at its place: one the block acts with, such as the page, gives no input. An
 * object written in place gives an input by property; another expression gives the input its parameter is, or, for a
 * parameter the block destructures, each of its properties, read from the expression.
 */
function inputsOf(args: readonly CalledArgument[], block: ChainableBlock, bound: ReadonlyMap<string, number>): ChainedBlock["inputs"] {
  return args.flatMap((argument, place) => {
    const declared = block.inputs.filter(({ parameter }) => parameter === place);
    if (declared.length === 0) return [];
    if ("properties" in argument) return argument.properties.map(({ key, ...written }) => ({ name: key, source: sourceOf(written, bound) }));
    return declared.map(({ name, destructured }) => ({
      name,
      source: sourceOf(destructured === true ? { ...argument, expression: `${argument.expression}.${name}` } : argument, bound),
    }));
  });
}

/** What a chain passes on: each data a block is given, from a block before or from the data of the test, with those given it. */
function dataOf(chain: readonly (ChainedBlock | ChainedRelay)[]): JourneyData[] {
  const data = new Map<string, { name: string; producer?: number; readers: number[] }>();
  for (const link of chain)
    if (link.kind === "block")
      for (const { source } of link.inputs) {
        if ("value" in source) continue;
        const producer = "block" in source ? source.block : undefined;
        const key = `${producer ?? ""}:${source.data}`;
        const found = data.get(key) ?? { name: source.data, ...(producer === undefined ? {} : { producer }), readers: [] };
        if (!found.readers.includes(link.number)) found.readers.push(link.number);
        data.set(key, found);
      }
  return [...data.values()];
}

/**
 * The chain of a journey across applications, from what its code does and the blocks of the repository.
 *
 * @remarks
 * A call is that of a block when it calls, by the name it is exported under, a block of the file it imports it from;
 * the others are left out. The blocks are numbered from 1 in the order of the calls; a relay comes after the block
 * before it in the code.
 *
 * @param path - The path of the file of the journey, relative to the root of the test repository.
 * @param code - What its code does; none for a file a syntax error keeps from being read.
 * @param blocks - The blocks of the repository.
 * @returns The journey.
 */
export function journeyChain(path: string, code: JourneyCode | undefined, blocks: readonly ChainableBlock[]): Journey {
  if (code === undefined) return { path, chain: [], applications: [], data: [], unreadable: true };
  const chain: (ChainedBlock | ChainedRelay)[] = [];
  const bound = new Map<string, number>();
  let count = 0;
  for (const step of code) {
    if (step.kind === "relay") {
      chain.push({ kind: "relay", from: step.from, to: step.to, after: count });
      continue;
    }
    const block = importedBlocks(path, [step.module], blocks).find(({ name }) => name === step.name);
    if (block === undefined) continue;
    count += 1;
    const { application, name, title, path: file } = block;
    chain.push({ kind: "block", number: count, application, name, title, path: file, inputs: inputsOf(step.arguments, block, bound), outputs: step.outputs });
    for (const output of step.outputs) bound.set(output, count);
  }
  const applications = [...new Set(chain.flatMap((link) => (link.kind === "block" ? [link.application] : [link.from, link.to])))];
  return { path, chain, applications, data: dataOf(chain) };
}
