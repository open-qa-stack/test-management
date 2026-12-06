import { CONFIG_FILE_NAME } from "../config/file-names.ts";

/** Variable that names the environment the tests run against. */
export const ENVIRONMENT_VARIABLE = "OQAS_ENVIRONMENT";

/** The file of the test repository Playwright runs before each run of the tests, which its configuration names. */
export const GLOBAL_SETUP_FILE = "global-setup.ts";

/** The comment that opens the Playwright configuration the harness writes, by which a design tells it from one a team wrote. */
export const PLAYWRIGHT_CONFIG_MARK = `// One project per application of ${CONFIG_FILE_NAME}; the harness gives each its base address when it runs the tests.`;

/** The suffix of the Playwright project of the journeys that start in an application, after its identifier. */
export const JOURNEYS_PROJECT_SUFFIX = "-journeys";

/**
 * The Playwright configuration of a test repository: a project per application, its tests in its folder, one for the
 * tests of its API, and one for the journeys across applications that start in it, in its folder of the journeys.
 */
export const PLAYWRIGHT_CONFIG = `import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

${PLAYWRIGHT_CONFIG_MARK}
interface Environment {
  name: string;
  uiUrl?: string;
  apis?: { baseUrl: string; key?: { header: string; prefix?: string; valueEnv: string } }[];
}
interface Application {
  id: string;
  environments: Environment[];
}
interface Configuration {
  applications: Application[];
  repository?: { appsDir?: string; testsDir?: string; journeysDir?: string; stateDir?: string };
}

const config = JSON.parse(readFileSync(join(import.meta.dirname, "${CONFIG_FILE_NAME}"), "utf8")) as Configuration;
const appsDir = config.repository?.appsDir ?? "apps";
const testsDir = config.repository?.testsDir ?? "tests";
const journeysDir = config.repository?.journeysDir ?? "journeys";
const stateDir = config.repository?.stateDir ?? ".oqas";
const environment = process.env.${ENVIRONMENT_VARIABLE};
const variable = (prefix: string, id: string) => \`\${prefix}_\${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}\`;
// The base address of an application: its interface, or else its first API.
const baseOf = (env: Environment | undefined) => env?.uiUrl ?? env?.apis?.[0]?.baseUrl;
// The address of its first API, ending with a slash: a test of the API gives each path relative to it, and keeps its own path, such as /api/.
const apiOf = (id: string, env: Environment | undefined) => (process.env[variable("OQAS_API_URL", id)] ?? env?.apis?.[0]?.baseUrl)?.replace(/\\/*$/, "/");
// The key that first API asks of every call, read from its variable: the request fixture sends it, and no test writes it.
const keyOf = (env: Environment | undefined) => {
  const key = env?.apis?.[0]?.key;
  return key === undefined ? {} : { [key.header]: \`\${key.prefix ?? ""}\${process.env[key.valueEnv] ?? ""}\` };
};

export default defineConfig({
  testDir: appsDir,
  // The data of each application whose environment gives a command to reset them are reset before each run.
  globalSetup: "./${GLOBAL_SETUP_FILE}",
  outputDir: join(stateDir, "test-results"),
  // A test left focused never passes for the others, and none is retried: a test that fails once has failed.
  forbidOnly: true,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: join(stateDir, "report"), open: "never" }], ["junit", { outputFile: join(stateDir, "junit.xml") }]],
  // What is kept of a failed test, for the report: its trace and a screenshot.
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  // The tests of the API of an application, in its folder api, are a project of their own: they call its API with the request fixture, and open no browser.
  projects: config.applications.flatMap((application) => {
    const env = application.environments.find((candidate) => candidate.name === environment);
    const testDir = join(appsDir, application.id, testsDir);
    const api = apiOf(application.id, env);
    // A test of the screens that prepares its data through the API reads its address here, wherever it runs.
    if (api !== undefined) process.env[variable("OQAS_API_URL", application.id)] = api;
    const baseURL = process.env[variable("OQAS_BASE_URL", application.id)] ?? baseOf(env);
    // A journey opens each other application it goes through on its base address, read here when the tests run by hand.
    if (baseURL !== undefined) process.env[variable("OQAS_BASE_URL", application.id)] = baseURL;
    return [
      { name: application.id, testDir, testIgnore: join(testDir, "api", "**"), use: { baseURL } },
      // The journeys that start in the application: its page is theirs, and each other application they go through has a tab of its own.
      { name: \`\${application.id}${JOURNEYS_PROJECT_SUFFIX}\`, testDir: join(journeysDir, application.id), use: { baseURL } },
      ...(api === undefined ? [] : [{ name: \`\${application.id}-api\`, testDir: join(testDir, "api"), use: { baseURL: api, extraHTTPHeaders: keyOf(env) } }]),
    ];
  }),
});
`;
