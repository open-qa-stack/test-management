import type { Application, LeftData } from "./types.ts";

/** Longest explanation of how the data of an application are put back. */
export const MAX_RESET_INSTRUCTIONS = 2000;

/**
 * The command that resets the data of an application in an environment before each run of the tests: that of the
 * environment, or else that of the application.
 *
 * @param application - The application.
 * @param environment - The name of the environment the tests run against.
 * @returns The command; `undefined` where the application has no such environment, or neither gives one.
 */
export function resetCommandOf(application: Application, environment: string): string | undefined {
  const found = application.environments.find((candidate) => candidate.name === environment);
  return found === undefined ? undefined : (found.resetCommand ?? application.resetCommand);
}

/**
 * The applications whose data are reset before each run of the tests in an environment.
 *
 * @param applications - The applications.
 * @param environment - The name of the environment the tests run against.
 * @returns The identifiers of those that give, or whose environment gives, a command that resets them.
 */
export function resetApplications(applications: readonly Application[], environment: string): string[] {
  return applications.filter((application) => resetCommandOf(application, environment) !== undefined).map((application) => application.id);
}

/**
 * What the tests may leave of the data they write on an application in an environment.
 *
 * @param application - The application.
 * @param environment - The name of the environment the tests run against.
 * @returns The level the environment sets; `preferably-restored` when it sets none.
 */
export function leftDataOf(application: Application, environment: string): LeftData {
  return application.environments.find((candidate) => candidate.name === environment)?.leftData ?? "preferably-restored";
}

/**
 * The applications whose data the person asks the tests to leave as they found them in an environment.
 *
 * @param applications - The applications.
 * @param environment - The name of the environment the tests run against.
 * @returns The identifiers of those whose environment says `restored`.
 */
export function restoredApplications(applications: readonly Application[], environment: string): string[] {
  return applications.filter((application) => leftDataOf(application, environment) === "restored").map((application) => application.id);
}

/**
 * How the person explains that the data of an application are put back in an environment, in their words: that of the
 * environment, or else that of the application.
 *
 * @param application - The application.
 * @param environment - The name of the environment the tests run against.
 * @returns The explanation; `undefined` where the application has no such environment, or neither gives one.
 */
export function resetInstructionsOf(application: Application, environment: string): string | undefined {
  const found = application.environments.find((candidate) => candidate.name === environment);
  return found === undefined ? undefined : (found.resetInstructions ?? application.resetInstructions);
}
