import type { ResolvedConfig } from "@open-qa-stack/domain";

/**
 * The secrets of a configuration that no text written by an agent may hold: every connection string and the
 * key of the model, as the environment gives them.
 *
 * @remarks
 * The passwords — of the test accounts, or inside a connection string — are not among them. The tools never
 * give them to the agent; one it still writes was read in the sources, and refusing it would refuse every
 * name that holds it, as an application name often does.
 *
 * @param config - The resolved configuration.
 * @param env - The environment the configuration reads.
 * @returns The values set and not empty.
 */
export function configSecrets(config: ResolvedConfig, env: Readonly<Record<string, string | undefined>>): string[] {
  const value = (variable: string): string[] => (env[variable] ? [env[variable]] : []);
  const connections = config.knowledge.flatMap((source) => (source.type === "postgresql" ? value(source.connectionStringEnv) : []));
  const key = config.model.mode === "github" || config.model.apiKeyEnv === undefined ? [] : value(config.model.apiKeyEnv);
  return [...new Set([...connections, ...key])];
}
