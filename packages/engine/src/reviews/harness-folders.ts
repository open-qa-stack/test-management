import { DEFAULT_REPOSITORY, type ConfigurationQueries } from "@open-qa-stack/domain";

/**
 * @param configuration - What tells the revision in force of the configuration, which names the folders.
 * @returns The folders the harness writes in the test repository, the state and the knowledge, each ending with `/`: no file of a test is in them.
 */
export async function harnessFolders(configuration: ConfigurationQueries): Promise<string[]> {
  const repository = (await configuration.inForce())?.document.repository;
  return [repository?.stateDir ?? DEFAULT_REPOSITORY.stateDir, repository?.knowledgeDir ?? DEFAULT_REPOSITORY.knowledgeDir].map((folder) =>
    folder.endsWith("/") ? folder : `${folder}/`,
  );
}
