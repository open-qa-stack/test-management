import { posix } from "node:path";
import type { Block } from "./block.ts";

/** The extensions an import may write for a TypeScript file, or none. */
const EXTENSION = /\.(?:[mc]?ts|[mc]?js)$/;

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
