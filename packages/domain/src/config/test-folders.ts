import type { Repository } from "./types.ts";
import { DEFAULT_REPOSITORY } from "./validate.ts";

/**
 * The folders of a test repository that hold its tests: that of the applications, and that of the journeys
 * across applications.
 *
 * @param repository - The layout the configuration gives; the default one for each folder it leaves out.
 * @returns The folders, relative to the root of the repository.
 */
export function testFolders(repository: Repository = {}): [string, string] {
  const { appsDir, journeysDir } = { ...DEFAULT_REPOSITORY, ...repository };
  return [appsDir, journeysDir];
}
