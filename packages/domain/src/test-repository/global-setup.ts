import { CONFIG_FILE_NAME } from "../config/file-names.ts";
import { ENVIRONMENT_VARIABLE } from "./playwright-config.ts";

/**
 * What Playwright runs before each run of the tests: the command that resets the data of each application in the
 * environment they run against, that of the environment or else that of the application, in the test repository. A
 * command that fails stops the run before its first test, with what it wrote.
 */
export const GLOBAL_SETUP = `import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Before each run of the tests, the data of each application are reset in the environment they run against, by the command of ${CONFIG_FILE_NAME}.
interface Environment {
  name: string;
  resetCommand?: string;
}
interface Application {
  id: string;
  resetCommand?: string;
  environments: Environment[];
}

export default function globalSetup(): void {
  const { applications } = JSON.parse(readFileSync(join(import.meta.dirname, "${CONFIG_FILE_NAME}"), "utf8")) as { applications: Application[] };
  const environment = process.env.${ENVIRONMENT_VARIABLE};
  for (const application of applications) {
    const env = application.environments.find((candidate) => candidate.name === environment);
    // The command of the environment takes the place of that of the application; an environment the tests do not run against is not reset.
    const command = env === undefined ? undefined : (env.resetCommand ?? application.resetCommand);
    if (command !== undefined) execSync(command, { cwd: import.meta.dirname, stdio: "pipe" });
  }
}
`;
