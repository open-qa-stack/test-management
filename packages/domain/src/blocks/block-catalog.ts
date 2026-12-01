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
 * The catalogue of the blocks of a test repository, from what the compiler reads of its files.
 *
 * @remarks
 * A function a blocks folder exports is a block when its body returns its step, `test.step`, with a written title;
 * another one is an anomaly, as is each of two blocks of one title, which results could not tell apart, and a block file
 * that imports a file of tests. Two blocks of one title stay in the catalogue. A test or a journey uses a block when it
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
    for (const { name, title, inputs, output, description } of functions) {
      if (title === undefined) anomalies.push({ kind: "not_a_step", path, name });
      else
        found.push({
          application,
          name,
          title,
          inputs,
          ...(output === undefined ? {} : { output }),
          ...(description === undefined ? {} : { description }),
          path,
        });
    }
    for (const imported of imports) if (TEST_FILE.test(imported)) anomalies.push({ kind: "imports_test", path, imported });
  }
  for (const { path, name, title } of found)
    if (found.filter((block) => block.title === title).length > 1) anomalies.push({ kind: "duplicate_title", path, name, title });
  const users = importers.map(({ path, kind, imports }) => ({
    path,
    kind,
    modules: new Set(imports.flatMap((specifier) => importedModule(path, specifier) ?? [])),
  }));
  const items = found.map((block) => {
    const modules = modulesOf(block.path);
    const using = users.filter((user) => modules.some((module) => user.modules.has(module)));
    const tests = using.filter(({ kind }) => kind === "test").map(({ path }) => path);
    const journeys = using.filter(({ kind }) => kind === "journey").map(({ path }) => path);
    return { ...block, usedBy: { tests, journeys } };
  });
  return { items, anomalies };
}
