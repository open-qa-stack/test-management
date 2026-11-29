import { apiUrlVariable, applicationVariable, type ApiKey, type Application } from "@open-qa-stack/domain";

/** The line of the code of a call that sends it with the `request` fixture, and names its response: `const response3 = await request.post(…`. */
const SENT = /^(const response(\d+) = await )request\./;

/**
 * The variable of the request context a test of the screens calls the API of an application with.
 *
 * @param application - Identifier of the application, such as `customer-desk`.
 * @returns Its name, such as `customerDeskApi`.
 */
export function apiContextVariable(application: string): string {
  return `${applicationVariable(application)}Api`;
}

/**
 * The line of a test of the screens that opens the request context of the API of an application: its base address is the
 * one the Playwright configuration gives, and it sends the key the API asks of every call, which the browser never sends.
 *
 * @param application - Identifier of the application.
 * @param key - The key its API asks, if any.
 * @returns The line, such as `const deskApi = await playwright.request.newContext({ baseURL: process.env.OQAS_API_URL_DESK });`.
 */
export function apiContextLine(application: string, key: ApiKey | undefined): string {
  const headers = key === undefined ? "" : `, extraHTTPHeaders: { ${JSON.stringify(key.header)}: \`${key.prefix ?? ""}\${process.env.${key.valueEnv}!}\` }`;
  return `const ${apiContextVariable(application)} = await playwright.request.newContext({ baseURL: process.env.${apiUrlVariable(application)}${headers} });`;
}

/**
 * The lines of a call of a test of the screens: sent with the request context of the API of its application, in place of the
 * `request` fixture, then asserted to succeed, so that a test whose data could not be prepared fails where they could not.
 *
 * @param lines - The lines of code of the call, as the tool that calls the API returned them.
 * @param application - Identifier of the application whose API it calls.
 * @returns The lines.
 */
export function onApiContext(lines: readonly string[], application: string): string[] {
  return lines.flatMap((line) => {
    const sent = SENT.exec(line);
    if (sent === null) return [line];
    return [line.replace(SENT, `$1${apiContextVariable(application)}.`), `await expect(response${sent[2]!}).toBeOK();`];
  });
}

/**
 * The key the first API of each application asks of every call in an environment: the API a test of the screens calls.
 *
 * @param applications - The applications.
 * @param environment - Name of the environment.
 * @returns The keys, by the identifier of their application; an application whose API asks none is left out.
 */
export function firstApiKeys(applications: readonly Application[], environment: string): Record<string, ApiKey> {
  return Object.fromEntries(
    applications.flatMap((application) => {
      const key = application.environments.find((candidate) => candidate.name === environment)?.apis?.[0]?.key;
      return key === undefined ? [] : [[application.id, key] as const];
    }),
  );
}
