import { declaredVariables, type VariableSections } from "./declared-variables.ts";
import type { ConfigError } from "./types.ts";

/** What a person does about a variable the instance does not have. */
const WHAT_TO_DO = "Set it, then start the instance again, or change the configuration.";

/**
 * What a variable is read as, by where the configuration names it: the key of an API of an environment, a credential
 * of a test account, the connection string of a source, or the key of the model.
 */
function readAs(config: VariableSections, path: string): string {
  const segments = path.split("/");
  const at = (rank: number): number => Number(segments[rank]);
  if (segments[1] === "model") return "the key of the model";
  if (segments[1] === "knowledge") return `the connection string of the source ${config.knowledge[at(2)]!.id}`;
  const application = config.applications[at(2)]!;
  if (segments[3] === "environments") {
    const environment = application.environments[at(4)]!;
    return `the key of the API ${environment.apis![at(6)]!.name} of ${application.name}, in the environment ${environment.name}`;
  }
  const account = application.authentication.accounts![at(5)]!;
  return `the ${segments[6] === "usernameEnv" ? "user name" : "password"} of the account ${account.name} of ${application.name}`;
}

/**
 * What the harness says of an error of the configuration found where the instance runs: for a variable that is not
 * set, which one, what the configuration reads it as, and what to do; for any other, where it is and what it says.
 *
 * @param config - The configuration, valid by its schema.
 * @param error - The error.
 * @returns The refusal, as the harness journals it.
 */
export function configurationRefusal(config: VariableSections, error: ConfigError): string {
  const variable = error.rule === "env-var-missing" ? declaredVariables(config).find(({ path }) => path === error.path) : undefined;
  if (variable === undefined) return `${error.path}: ${error.message}`;
  return (
    `[CONFIG-VARIABLE] The configuration was refused: The variable ${variable.name} is not set where the instance runs, ` +
    `and the configuration reads it as ${readAs(config, error.path)}. ${WHAT_TO_DO}`
  );
}
