import { dirname, relative, resolve, sep } from "node:path";
import {
  apiUrlVariable,
  baseUrlVariable,
  coversPage,
  ENVIRONMENT_VARIABLE,
  forbiddenAreas,
  forbiddenPage,
  secretVariables,
  type DesignatedElement,
  type ForbiddenArea,
  type ResolvedConfig,
} from "@open-qa-stack/domain";
import { moduleSyntax, secretForms, type ModuleImport, type SpecLocator } from "@open-qa-stack/tools";

/** The only package a generated test may import. */
export const TEST_MODULE = "@playwright/test";

/** A module path that names a test file, with or without its extension. */
const TEST_FILE = /\.(spec|test)(\.[cm]?[jt]sx?)?$/;

/** The value of an environment variable the configuration names, which no generated test may hold. */
export interface DeclaredSecret {
  /** Name of the variable. */
  readonly variable: string;
  /** Its value, as the environment gives it. */
  readonly value: string;
}

/**
 * Every address the configuration declares, as it is written and by its host alone: the user interfaces and
 * the APIs of each environment, and the contracts served at a URL.
 *
 * @param config - The resolved configuration.
 * @returns The forms, each once.
 */
export function declaredAddresses(config: ResolvedConfig): string[] {
  const urls = [
    ...config.applications.flatMap((application) =>
      application.environments.flatMap((environment) => [
        ...(environment.uiUrl === undefined ? [] : [environment.uiUrl]),
        ...(environment.apis ?? []).map((api) => api.baseUrl),
      ]),
    ),
    ...config.knowledge.flatMap((source) => (source.type === "openapi" && source.url !== undefined ? [source.url] : [])),
  ];
  return [...new Set(urls.flatMap((url) => [url.replace(/(?<!\/)\/+$/, ""), new URL(url).host]))];
}

/**
 * The values of the secrets the configuration names: the connection strings and the key of the model. The
 * credentials of the test accounts are none: a test may hold them.
 *
 * @param config - The resolved configuration.
 * @param env - The environment the configuration reads.
 * @returns Each variable set and not empty, with its value.
 */
export function declaredSecrets(config: ResolvedConfig, env: Readonly<Record<string, string | undefined>>): DeclaredSecret[] {
  const names = [...new Set(secretVariables(config).map((variable) => variable.name))];
  return names.flatMap((variable) => (env[variable] ? [{ variable, value: env[variable] }] : []));
}

/**
 * The packages a generated test may import: those the `package.json` of the test repository declares, its
 * team choosing its tools by installing them, and `@playwright/test` when it declares none.
 *
 * @param manifest - The text of `package.json`; none when it cannot be read.
 * @returns The names of the packages, each once.
 */
export function testPackages(manifest: string | undefined): string[] {
  const parsed = parseManifest(manifest);
  const names = [parsed?.dependencies, parsed?.devDependencies].flatMap((section) =>
    section !== null && typeof section === "object" ? Object.keys(section) : [],
  );
  return names.length === 0 ? [TEST_MODULE] : [...new Set(names)];
}

/** The sections of a `package.json` that list packages; none when it cannot be read. */
function parseManifest(manifest: string | undefined): { readonly dependencies?: unknown; readonly devDependencies?: unknown } | undefined {
  if (manifest === undefined) return undefined;
  try {
    return (JSON.parse(manifest) as { dependencies?: unknown; devDependencies?: unknown } | null) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Refuses every import of a test but the packages of the test repository, or a path inside one, and the
 * relative paths inside the test repository that name no other test file.
 *
 * @param imports - The modules the test imports.
 * @param path - Absolute path of the test.
 * @param repositoryRoot - Absolute path of the test repository.
 * @param packages - The packages a test may import, as `testPackages` gives them.
 * @param fixtures - The module of the fixtures of the repository, as the test imports it, when it has some.
 * @returns A sentence for each refused import, which names its module.
 */
export function importErrors(
  imports: readonly ModuleImport[],
  path: string,
  repositoryRoot: string,
  packages: readonly string[] = [TEST_MODULE],
  fixtures?: string,
): string[] {
  // Where the repository has fixtures, Playwright itself is imported through them: its own test would lack them.
  const names = fixtures === undefined ? packages : packages.filter((name) => name !== TEST_MODULE);
  const allowed = `import only ${names.length === 0 ? "" : `${names.join(", ")} or `}a relative path inside the test repository`;
  return imports.flatMap(({ module, line }) => {
    if (fixtures !== undefined && module === TEST_MODULE)
      return [`Line ${line} imports ${TEST_MODULE}; import test and expect from "${fixtures}", the fixtures of the test repository.`];
    if (module !== undefined && names.some((name) => module === name || module.startsWith(`${name}/`))) return [];
    if (module === undefined) return [`Line ${line} imports a module whose name is computed; ${allowed}.`];
    if (!module.startsWith("./") && !module.startsWith("../")) return [`Line ${line} imports ${module}; ${allowed}.`];
    const inside = relative(repositoryRoot, resolve(dirname(path), module));
    if (inside === ".." || inside.startsWith(`..${sep}`)) return [`Line ${line} imports ${module}, outside the test repository.`];
    if (TEST_FILE.test(module)) return [`Line ${line} imports ${module}, another test file; a test never imports another.`];
    return [];
  });
}

/** What writes a file from a test: a download saved, a browser state stored, a PDF, or any `path` option. */
const FILE_WRITE = /\.(saveAs|storageState|pdf)\s*\(|\bpath\s*:/;

/**
 * Refuses a test that writes a file: what a test leaves goes where the runner puts it, never where the
 * test says.
 *
 * @param content - Text of the test.
 * @returns A sentence when it writes one.
 */
export function fileErrors(content: string): string[] {
  return FILE_WRITE.test(content)
    ? [
        'The test writes a file (saveAs, storageState, pdf or a path option); a test writes no file, the runner keeps what it needs. To compare a page with its references, use await expect(page).toHaveScreenshot() and await expect(page.locator("body")).toMatchAriaSnapshot().',
      ]
    : [];
}

/**
 * The environment variables a run gives the tests: the name of the environment, the base address of each application
 * and that of its API, the credentials of the test accounts and the keys of the APIs, as the configuration names them.
 *
 * @param config - The resolved configuration.
 * @returns Their names, each once, in the order of the file.
 */
export function runVariables(config: ResolvedConfig): string[] {
  const names = config.applications.flatMap((application) => [
    baseUrlVariable(application.id),
    apiUrlVariable(application.id),
    ...(application.authentication.accounts ?? []).flatMap((account) => [account.usernameEnv, account.passwordEnv]),
    ...application.environments.flatMap((environment) => (environment.apis ?? []).flatMap((api) => (api.key === undefined ? [] : [api.key.valueEnv]))),
  ]);
  return [...new Set([ENVIRONMENT_VARIABLE, ...names])];
}

/** A variable a test reads from the environment: `process.env.NAME` or `process.env["NAME"]`. */
const READ_VARIABLE = /process\.env(?:\.([A-Za-z_$][\w$]*)|\[\s*["'`]([^"'`]+)["'`]\s*\])/g;

/**
 * Refuses a test that reads a variable no run gives the tests, such as the name of a credential the agent made up:
 * it reads `undefined` at every run.
 *
 * @param content - Text of the test.
 * @param variables - The variables a run gives, as `runVariables` gives them.
 * @returns A sentence for each such variable, once, which names those a run gives.
 */
export function variableErrors(content: string, variables: readonly string[]): string[] {
  const read = [...content.matchAll(READ_VARIABLE)].map((match) => match[1] ?? match[2]!);
  return [...new Set(read)]
    .filter((name) => !variables.includes(name))
    .map((name) => `The test reads process.env.${name}, which no run sets: it would be undefined. A test reads only ${variables.join(", ")}.`);
}

/**
 * Refuses a test that holds an address the configuration declares.
 *
 * @param content - Text of the test.
 * @param addresses - The declared addresses, as `declaredAddresses` gives them.
 * @returns A sentence for each address it holds.
 */
export function addressErrors(content: string, addresses: readonly string[]): string[] {
  return addresses
    .filter((address) => content.includes(address))
    .map((address) => `The test holds ${address}, an address of the configuration; reach the application with a path relative to its base URL.`);
}

/**
 * What the people of the project forbid the agents in an environment, by application.
 *
 * @param config - The resolved configuration.
 * @param environment - The name of the environment.
 * @returns The areas of each application that forbids some there.
 */
export function forbiddenByApplication(config: ResolvedConfig, environment: string): Record<string, readonly ForbiddenArea[]> {
  return Object.fromEntries(
    config.applications.flatMap((application) => {
      const areas = forbiddenAreas(application, environment);
      return areas.length === 0 ? [] : [[application.id, areas]];
    }),
  );
}

/**
 * Refuses a test that does what the people of the project forbid the agents: it opens a page forbidden, or it uses the
 * locator of an element forbidden, on the pages the area covers that it opens, or anywhere for an area of every page.
 *
 * @remarks
 * It is read in the code of the test: the paths it opens with `goto`, and its locators. What the test does inside a zone
 * forbidden, by the locator of another element, is not seen.
 *
 * @param content - The text of the test.
 * @param locators - The locators it uses.
 * @param areas - The areas forbidden in the applications it acts on.
 * @returns A sentence for each area it breaks.
 */
export function forbiddenErrors(content: string, locators: readonly SpecLocator[], areas: readonly ForbiddenArea[]): string[] {
  const paths = [...content.matchAll(/\.goto\(\s*(["'`])(\/[^"'`?#]*)/g)].map((match) => match[2]!);
  const pages = [...new Set(paths.flatMap((path) => forbiddenPage(areas, path) ?? []))].map(
    (area) => `The test opens a page the people of the project forbid the agents, "${area.name}" (${area.page}): write the scenario without it.`,
  );
  const elements = areas
    .filter((area) => area.element !== undefined && (area.page === undefined || paths.some((path) => coversPage(area, path))))
    .flatMap((area) => {
      const used = locators.find((locator) => locates(locator, area.element!));
      return used === undefined
        ? []
        : [`The test uses ${used.code}, which the people of the project forbid the agents as "${area.name}": write the scenario without it.`];
    });
  return [...pages, ...elements];
}

/** Whether a locator of a test is that of an element designated, by the same way and the same name, whatever part of the page it is in. */
function locates(locator: SpecLocator, element: DesignatedElement): boolean {
  if ("role" in element)
    return locator.code.startsWith("getByRole(") && locator.role === element.role && (element.name === undefined || locator.text === element.name);
  const [method, text] =
    "label" in element
      ? ["getByLabel(", element.label]
      : "placeholder" in element
        ? ["getByPlaceholder(", element.placeholder]
        : "testId" in element
          ? ["getByTestId(", element.testId]
          : ["getByText(", element.text];
  return locator.code.startsWith(method) && locator.text === text;
}

/**
 * Refuses a proposal that holds the value of a variable the configuration names, in any form a tool may
 * show it.
 *
 * @param text - Text of the proposal.
 * @param secrets - The declared values.
 * @returns A sentence for each variable whose value it holds, which names the variable, never the value.
 */
export function secretValueErrors(text: string, secrets: readonly DeclaredSecret[]): string[] {
  return heldVariables(text, secrets).map((variable) => `The proposal holds the value of ${variable}; read it with process.env.${variable} instead.`);
}

/**
 * The variables the configuration names whose value a text holds, in any form a tool may show it.
 *
 * @param text - The text.
 * @param secrets - The declared values.
 * @returns The names of the variables, never their values.
 */
export function heldVariables(text: string, secrets: readonly DeclaredSecret[]): string[] {
  return secrets.filter(({ value }) => secretForms(value).some((form) => text.includes(form))).map(({ variable }) => variable);
}

/**
 * The locators of the text of a test, such as the skeleton the harness writes for a scenario.
 *
 * @param text - The text.
 * @returns Its locators, as its outline reads them; none for a text that does not parse.
 */
export async function locatorsOf(text: string): Promise<readonly SpecLocator[]> {
  const syntax = await moduleSyntax(text);
  return syntax.ok ? syntax.outline.locators : [];
}
