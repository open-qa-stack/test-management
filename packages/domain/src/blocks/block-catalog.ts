import type { Block, BlockAnomaly, BlockCatalog, BlockFile, ImportingFile } from "./block.ts";
import type { JourneyCode } from "./journey.ts";
import { blockRequirements } from "./block-requirements.ts";
import { importedBlocks } from "./imported-blocks.ts";
import { journeyChain } from "./journey-chain.ts";

/** A file of tests, by its name. */
const TEST_FILE = /\.(?:spec|test)\.[mc]?[jt]s$/;

/**
 * The catalogue of the blocks of a test repository, from what the compiler reads of its files.
 *
 * @remarks
 * A function a blocks folder exports is a block when its body returns its step, `test.step`, with a written title;
 * another one is an anomaly, as is each of two blocks of one title, which results could not tell apart, each of two
 * blocks of one identifier, and a block file that imports a file of tests. Two blocks of one title stay in the
 * catalogue, and so do two blocks of one identifier, without it: it names neither. A test or a journey uses a block when it
 * imports its file: a file that imports a block without calling it is counted.
 *
 * @param files - The files of the blocks folders, in the order of their paths.
 * @param importers - The files of tests and of journeys.
 * @param journeys - The files of journeys, each with what its code does, none for one that cannot be read; none by default.
 * @param tests - The files of tests of the applications, each with what its code does, none for one that cannot be read; none
 * by default. With the journeys, they tell what each block needs before it.
 */
export function blockCatalog(
  files: readonly BlockFile[],
  importers: readonly ImportingFile[],
  journeys: readonly { readonly path: string; readonly code: JourneyCode | undefined }[] = [],
  tests: readonly { readonly path: string; readonly code: JourneyCode | undefined }[] = [],
): BlockCatalog {
  const anomalies: BlockAnomaly[] = [];
  const found: Omit<Block, "usedBy">[] = [];
  for (const { path, application, functions, imports, unreadable } of files) {
    if (unreadable === true) anomalies.push({ kind: "unreadable", path });
    for (const { name, id, title, signature, inputs, output, description, steps, code } of functions) {
      if (title === undefined) anomalies.push({ kind: "not_a_step", path, name });
      else
        found.push({
          ...(id === undefined ? {} : { id }),
          application,
          name,
          title,
          signature,
          inputs,
          ...(output === undefined ? {} : { output }),
          ...(description === undefined ? {} : { description }),
          ...(steps === undefined ? {} : { steps }),
          path,
          code,
        });
    }
    for (const imported of imports) if (TEST_FILE.test(imported)) anomalies.push({ kind: "imports_test", path, imported });
  }
  for (const { path, name, title } of found)
    if (found.filter((block) => block.title === title).length > 1) anomalies.push({ kind: "duplicate_title", path, name, title });
  const shared = new Set<string>();
  for (const { path, name, id } of found)
    if (id !== undefined && found.filter((block) => block.id === id).length > 1) {
      anomalies.push({ kind: "duplicate_id", path, name, id });
      shared.add(id);
    }
  const users = importers.map(({ path, kind, imports }) => ({ path, kind, blocks: new Set(importedBlocks(path, imports, found)) }));
  const chains = journeys.map(({ path, code }) => journeyChain(path, code, found));
  const requirements = blockRequirements([...chains, ...tests.map(({ path, code }) => journeyChain(path, code, found))]);
  const items = found.map((block) => {
    const using = users.filter((user) => user.blocks.has(block));
    const requires = requirements.get(`${block.path}#${block.name}`);
    const tests = using.filter(({ kind }) => kind === "test").map(({ path }) => path);
    const journeys = using.filter(({ kind }) => kind === "journey").map(({ path }) => path);
    // An identifier two blocks bear names neither.
    const { id, ...unnamed } = block;
    return { ...(id === undefined || shared.has(id) ? unnamed : block), usedBy: { tests, journeys }, ...(requires === undefined ? {} : { requires }) };
  });
  return { items, anomalies, journeys: chains };
}
