import { answerExpression, placeholdersOf, referenceOf, replacePlaceholders } from "./api-references.ts";

/** The methods an agent calls an API with: those that read, then those that write. */
export const API_METHODS = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"] as const;

/** A method an agent calls an API with. */
export type ApiMethod = (typeof API_METHODS)[number];

/** The methods that create, change or remove data. */
export const WRITING_METHODS: readonly ApiMethod[] = ["POST", "PUT", "PATCH", "DELETE"];

/** A call of an API, as the agent wrote it: placeholders kept, never a secret. */
export interface ApiCall {
  readonly method: ApiMethod;
  /** Its path, relative to the address of the API, placeholders kept. */
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly headers?: Readonly<Record<string, string>>;
  /** Its JSON body. */
  readonly body?: unknown;
}

/** Where a test reads a credential of a declared test account: the environment variable that holds it. */
export type CredentialVariable = (account: string, field: "username" | "password") => string;

/**
 * The expression a test gives a string of a call with: a string literal, or a template literal that reads each placeholder,
 * a credential from the environment and a value of an earlier answer from its body.
 */
function stringCode(text: string, variable: CredentialVariable): string {
  if (placeholdersOf(text).length === 0) return JSON.stringify(text);
  const escaped = text.replace(/[`\\]/g, (sign) => `\\${sign}`).replace(/\$\{/g, "\\${");
  return `\`${replacePlaceholders(escaped, (written) => {
    const reference = referenceOf(written)!;
    return reference.kind === "credential"
      ? `\${process.env.${variable(reference.account, reference.field)}!}`
      : `\${${answerExpression(reference.action, reference.path)}}`;
  })}\``;
}

/** The literal a test gives a JSON value with, its strings read as `stringCode` does. */
function valueCode(value: unknown, variable: CredentialVariable): string {
  if (typeof value === "string") return stringCode(value, variable);
  if (Array.isArray(value)) return `[${value.map((item) => valueCode(item, variable)).join(", ")}]`;
  if (typeof value === "object" && value !== null)
    return `{ ${Object.entries(value)
      .map(([key, item]) => `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${valueCode(item, variable)}`)
      .join(", ")} }`;
  return JSON.stringify(value);
}

/**
 * The lines of a test that make a call again with the `request` fixture of Playwright, and read its JSON answer when it
 * gave one, so that a later call or assertion reads its values.
 *
 * @remarks
 * An answer without a body, as a refusal for too many requests may be, reads as `undefined` rather than throwing: the
 * assertion of its status then tells the status the API answered.
 *
 * Its path is written without its leading slash: Playwright resolves it against the address of the API, given as
 * `baseURL` with a trailing slash, and keeps the path of that address, such as `/api/`, which a leading slash would drop.
 *
 * @param call - The call, placeholders kept.
 * @param action - The number of the action of the call, which names its response and its body.
 * @param json - Whether it answered JSON.
 * @param variable - Where a credential of an account is read.
 * @returns The lines of code.
 */
export function apiCallCode(call: ApiCall, action: number, json: boolean, variable: CredentialVariable): string {
  const options = [
    ...(call.query === undefined || Object.keys(call.query).length === 0 ? [] : [`params: ${valueCode(call.query, variable)}`]),
    ...(call.headers === undefined || Object.keys(call.headers).length === 0 ? [] : [`headers: ${valueCode(call.headers, variable)}`]),
    ...(call.body === undefined ? [] : [`data: ${valueCode(call.body, variable)}`]),
  ];
  const sent = `await request.${call.method.toLowerCase()}(${stringCode(call.path.replace(/^\/+/, ""), variable)}${options.length === 0 ? "" : `, { ${options.join(", ")} }`});`;
  return [`const response${action} = ${sent}`, ...(json ? [`const body${action} = await response${action}.json().catch(() => undefined);`] : [])].join("\n");
}
