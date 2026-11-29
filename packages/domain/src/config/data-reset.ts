import type { Application } from "./types.ts";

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
