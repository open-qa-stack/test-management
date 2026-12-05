import type { Block } from "@open-qa-stack/domain";
import { relativeModule } from "./test-fixtures.ts";

/** What the sheet of a journey across applications says of its blocks: it is written with them, and creates those it lacks. */
export const JOURNEY_BLOCKS =
  "A journey across applications is written with blocks: each step that does a business action of one application calls a block of that application. When no block does it, create one, and give its file in blocks of run_test.";

/** The blocks a block needs before it, as a line of the sheet ends; nothing for a block that needs none. */
function needs(requires: Block["requires"]): string {
  if (requires === undefined) return "";
  return ` (needs before it: ${requires.map(({ name, input }) => `${name}, whose output gives ${input}`).join("; ")})`;
}

/**
 * What the sheet of a scenario tells of the blocks of the test repository: those of the applications it acts on, each
 * with how a test calls it, the title of its step, the module the test imports it from, what it does and the blocks it
 * needs before it, as the tests and the journeys that call it give its inputs. Neither their
 * code nor what the catalogue keeps apart. A journey across applications is told first that it is written with blocks.
 *
 * @param testPath - Path of the test, relative to the root of the test repository.
 * @param applications - The applications the scenario acts on, by their identifiers.
 * @param blocks - The blocks of the catalogue.
 * @param journey - Whether the scenario is a journey across applications.
 * @returns The lines of the sheet; none when no application of the scenario has a block and it is no journey.
 */
export function blockSheet(testPath: string, applications: readonly string[], blocks: readonly Block[], journey = false): string[] {
  const told = blocks.filter((block) => applications.includes(block.application));
  const composed = journey ? [JOURNEY_BLOCKS] : [];
  if (told.length === 0) return composed;
  return [
    ...composed,
    "Blocks of these applications: a step that does what one does imports it and calls it, rather than write its actions again.",
    ...told.map(
      ({ name, signature, title, path, description, requires }) =>
        `- ${name}${signature}, step "${title}", from "${relativeModule(testPath, path)}"${description === undefined ? "" : `: ${description}`}${needs(requires)}`,
    ),
  ];
}
