import type { Block } from "@open-qa-stack/domain";
import { relativeModule } from "./test-fixtures.ts";

/**
 * What the sheet of a scenario tells of the blocks of the test repository: those of the applications it acts on, each
 * with how a test calls it, the title of its step, the module the test imports it from and what it does. Neither their
 * code nor what the catalogue keeps apart.
 *
 * @param testPath - Path of the test, relative to the root of the test repository.
 * @param applications - The applications the scenario acts on, by their identifiers.
 * @param blocks - The blocks of the catalogue.
 * @returns The lines of the sheet; none when no application of the scenario has a block.
 */
export function blockSheet(testPath: string, applications: readonly string[], blocks: readonly Block[]): string[] {
  const told = blocks.filter((block) => applications.includes(block.application));
  if (told.length === 0) return [];
  return [
    "Blocks of these applications: a step that does what one does imports it and calls it, rather than write its actions again.",
    ...told.map(
      ({ name, signature, title, path, description }) =>
        `- ${name}${signature}, step "${title}", from "${relativeModule(testPath, path)}"${description === undefined ? "" : `: ${description}`}`,
    ),
  ];
}
