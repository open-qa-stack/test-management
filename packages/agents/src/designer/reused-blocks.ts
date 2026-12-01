import { importedBlocks, type Block } from "@open-qa-stack/domain";
import { moduleSyntax } from "@open-qa-stack/tools";

/**
 * The blocks a test reuses: those of each file of blocks it imports, as the catalogue counts them.
 *
 * @param path - Path of the test, relative to the root of the test repository.
 * @param content - Its text.
 * @param blocks - The blocks of the catalogue.
 * @returns Each as `<application>/<name>`; none for a text that does not parse.
 */
export async function reusedBlocks(path: string, content: string, blocks: readonly Block[]): Promise<string[]> {
  const syntax = await moduleSyntax(content);
  if (!syntax.ok) return [];
  const specifiers = syntax.imports.flatMap((imported) => imported.module ?? []);
  return importedBlocks(path, specifiers, blocks).map((block) => `${block.application}/${block.name}`);
}
