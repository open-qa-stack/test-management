import { posix } from "node:path";
import type { Block, BlockAnomaly, BlockCatalog, BlockFile, ImportingFile } from "./block.ts";

/** The extensions an import may write for a TypeScript file, or none. */
const EXTENSION = /\.(?:[mc]?ts|[mc]?js)$/;

/** A file of tests, by its name. */
const TEST_FILE = /\.(?:spec|test)\.[mc]?[jt]s$/;

/**
 * The file an import names, relative to the root of the test repository and without its extension; none for a package.
 *
 * @param from - The path of the importing file, relative to the root.
 * @param specifier - What the import writes, such as `./blocks/quote.ts`.
 */
export function importedModule(from: string, specifier: string): string | undefined {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) return undefined;
  return posix.join(posix.dirname(from), specifier).replace(EXTENSION, "");
}

/** The paths, without their extensions, that name a file of blocks: the file itself, or its folder for an `index`. */
function modulesOf(path: string): string[] {
  const module = path.replace(EXTENSION, "");
  return posix.basename(module) === "index" ? [module, posix.dirname(module)] : [module];
}

/**
 * The blocks a file imports: those of each file of blocks it imports, by a relative path.
 *
 * @param from - The path of the importing file, relative to the root.
 * @param specifiers - What its imports write, such as `../../blocks/quote.ts`.
 * @param blocks - The blocks it may import.
 * @returns Those whose file it imports, in their order.
 */
export function importedBlocks<Imported extends Pick<Block, "path">>(from: string, specifiers: readonly string[], blocks: readonly Imported[]): Imported[] {
  const modules = new Set(specifiers.flatMap((specifier) => importedModule(from, specifier) ?? []));
  return blocks.filter((block) => modulesOf(block.path).some((module) => modules.has(module)));
}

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
 */
export function blockCatalog(files: readonly BlockFile[], importers: readonly ImportingFile[]): BlockCatalog {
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
  const items = found.map((block) => {
    const using = users.filter((user) => user.blocks.has(block));
    const tests = using.filter(({ kind }) => kind === "test").map(({ path }) => path);
    const journeys = using.filter(({ kind }) => kind === "journey").map(({ path }) => path);
    // An identifier two blocks bear names neither.
    const { id, ...unnamed } = block;
    return { ...(id === undefined || shared.has(id) ? unnamed : block), usedBy: { tests, journeys } };
  });
  return { items, anomalies };
}
