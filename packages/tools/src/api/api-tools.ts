import type { Account, Application, NamedApi, ToolDefinition } from "@open-qa-stack/domain";
import { redact, secretForms } from "../browser/redact.ts";
import { scopedToolName } from "../common/tool-name.ts";
import { API_METHODS, apiCallCode, WRITING_METHODS, type ApiCall } from "./api-call-code.ts";
import { placeholdersOf, referenceOf, replacePlaceholders, valueAt } from "./api-references.ts";
import { changingPaths } from "./changing-paths.ts";

/** Most characters of an answer the agent is given. */
export const MAX_ANSWER_CHARACTERS = 20_000;
/** The wait for an answer, by default. */
export const API_TIMEOUT_MS = 15_000;
/** The fields of a body that name the record a call created. */
const IDENTIFIER = /^(?:id|.+Id|.+_id)$/;

/** What the API tools of a session need. */
export interface ApiAccess {
  /** Name of the environment the session works on. */
  readonly environment: string;
  /** Environment holding the credentials of the test accounts. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Sends a request; the `fetch` of the platform by default. */
  readonly fetch?: typeof fetch;
  /** Wait for an answer; `API_TIMEOUT_MS` by default. */
  readonly timeoutMs?: number;
  /** The secrets besides the passwords of the test accounts that no answer the model is given may show; none by default. */
  readonly secrets?: readonly string[];
  /**
   * Gives the next number of an action, which a plan cites; the tools count their own calls from 1 by default. A
   * harness that numbers the actions of the browser too gives its own count, so that both share one numbering.
   */
  readonly number?: () => number;
  /**
   * Told the whole body of each answer, by the number of its action and with its secrets masked: the model is given a
   * long body cut, and a harness that checks what a plan expects of an answer needs all of it. None by default.
   */
  readonly whole?: (action: number, body: unknown) => void;
}

/** The body a call answered with, kept by its number for the placeholders of later calls. */
type Answers = Map<number, unknown>;

/** What a tool returns for a call that was made. */
interface Answered {
  readonly action: number;
  readonly status: number;
  /** Where the record it created is, when it said. */
  readonly location?: string;
  readonly body: unknown;
  readonly truncated?: true;
  /** For a call that reads, the paths of the values of its body that changed when it was made again at once: a test never expects them. */
  readonly changing?: readonly string[];
  /** The lines of code that make the call again in a test. */
  readonly code: string;
  /** What the first call that wrote as a test account is told of that account, which every test signs in with. */
  readonly note?: string;
}

/** The methods that read: a call of one is made twice, to tell the values of its body that change from one call to the next. */
const READING_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Gives a session a tool to call the API of each application that has one in its environment: `<application>_call_api`.
 *
 * @remarks
 * Each call that got an answer is an action, numbered as the browser numbers its own, and its result gives the lines of a
 * test that make it again with the `request` fixture of Playwright. A value is never written in the clear when it is a
 * secret: `{{demo.password}}` stands for the password of the test account `demo`, read from the environment, and
 * `{{3.id}}` for the value `id` of the body the action 3 answered, so that a test reads it from that answer. A method
 * that writes is refused in an environment explored `read-only`, and `DELETE` on a record the session did not create.
 *
 * A test account is the one every test signs in with. A call acts as an account when it reads a value of the answer of a
 * call that sent the credentials of that account, or of one that acted as it. The first such call that wrote, for each
 * account, is told so with its answer: what it changed of the account stays for every test, and the tools cannot tell
 * what that is.
 *
 * @param applications - The applications of the configuration.
 * @param access - The environment, the credentials and how to send.
 * @returns The tools, one for each application that has an API in the environment.
 */
export function apiTools(applications: readonly Application[], access: ApiAccess): ToolDefinition[] {
  let count = 0;
  const number = access.number ?? (() => (count += 1));
  const answers: Answers = new Map();
  // The test account each answer was got as, by the number of its action, and the accounts a call was already told of.
  const actors = new Map<number, string>();
  const told = new Set<string>();
  return applications.flatMap((application) => {
    const environment = application.environments.find((candidate) => candidate.name === access.environment);
    const apis = environment?.apis ?? [];
    if (apis.length === 0) return [];
    const writes = environment?.exploration === "read-write";
    const created = new Set<string>();
    const accounts = application.authentication.accounts ?? [];
    const keys = apis.flatMap((api) => (api.key === undefined ? [] : [access.env[api.key.valueEnv]]));
    const secrets = [...accounts.flatMap((account) => [access.env[account.passwordEnv]]), ...keys, ...(access.secrets ?? [])]
      .filter((secret): secret is string => secret !== undefined && secret !== "")
      .flatMap(secretForms);
    const variable = (account: string, field: "username" | "password"): string => credentialVariable(accounts, account, field);
    const names = apis.map((api) => api.name);
    return [
      {
        name: scopedToolName(application.id, "call_api"),
        description: [
          `Calls the API of ${application.name} in the environment ${access.environment}: ${names.join(", ")}. Give the method and the path relative to the address of the API, then the query, the headers and the JSON body it needs.`,
          `Write {{<account>.username}} or {{<account>.password}} for a credential of a test account (accounts: ${accounts.length === 0 ? "none" : accounts.map((account) => account.name).join(", ")}), and {{<action>.<path>}} for a value of the body an earlier call answered, such as {{3.id}}: never the value itself.`,
          writes
            ? `Methods that write create, change or remove data: create the data of each test, with a value of its own, and remove only what you created.${accounts.length === 0 ? "" : " Every test signs in with the test accounts: change nothing of an account itself, such as its profile, its password or what it is tied to, and try a call that would with an account you create, where the application lets one sign up."}`
            : "This environment is explored without changing any data: only GET, HEAD and OPTIONS are sent.",
          'Returns the status, where a record created is, the body, the lines of code that make the call again in a test, and "action", its number: a plan cites it in the steps the call does.',
          'A call that reads is made twice: "changing" lists the values of the body that changed between the two, such as a date or a generated identifier; a test never expects them.',
          ...keyed(apis),
        ].join(" "),
        parameters: {
          type: "object",
          properties: {
            method: { enum: [...API_METHODS] },
            path: { type: "string", description: "The path, from /, such as /customers/{{3.id}}." },
            query: { type: "object", additionalProperties: { type: "string" } },
            headers: { type: "object", additionalProperties: { type: "string" } },
            body: { description: "The JSON body." },
            ...(names.length > 1 ? { api: { enum: names } } : {}),
          },
          required: ["method", "path", ...(names.length > 1 ? ["api"] : [])],
          additionalProperties: false,
        },
        execute: async (args) => {
          const { api: named, ...asked } = args as ApiCall & { api?: string };
          const api = apis.find((candidate) => candidate.name === named) ?? apis[0]!;
          const call = withoutKey(asked, api);
          if (WRITING_METHODS.includes(call.method) && !writes)
            return {
              error: `Nothing was sent: ${call.method} creates, changes or removes data, and the environment ${access.environment} is explored without changing any. Read what the API answers with GET, note what the operation needs, and go on.`,
            };
          const unknown = unknownPlaceholders(call, accounts, answers);
          if (unknown.length > 0)
            return {
              error: `Nothing was sent: ${unknown.map((written) => `{{${written}}}`).join(", ")} names neither a test account and its username or password nor a value of the body of an earlier call. Write {{<account>.username}}, {{<account>.password}} or {{<action>.<path>}}, such as {{3.id}}.`,
            };
          const resolve = (text: string): string => resolved(text, accounts, answers, access.env);
          const path = resolve(call.path);
          if (call.method === "DELETE" && !created.has(path))
            return {
              error: `Nothing was sent: ${path} is no record this session created, and an exploration removes only what it created. Create a record of your own with POST, then remove that one.`,
            };
          const url = new URL(`${api.baseUrl.replace(/\/$/, "")}${path}`);
          for (const [key, value] of Object.entries(call.query ?? {})) url.searchParams.set(key, resolve(value));
          const headers = {
            ...Object.fromEntries(Object.entries(call.headers ?? {}).map(([key, value]) => [key, resolve(value)])),
            ...keyHeader(api, access.env),
          };
          const send = () =>
            (access.fetch ?? fetch)(url, {
              method: call.method,
              headers: { accept: "application/json", ...(call.body === undefined ? {} : { "content-type": "application/json" }), ...headers },
              ...(call.body === undefined ? {} : { body: JSON.stringify(deepResolved(call.body, resolve)) }),
              signal: AbortSignal.timeout(access.timeoutMs ?? API_TIMEOUT_MS),
            });
          let response: Response;
          try {
            response = await send();
          } catch (error) {
            return {
              error: `${call.method} ${path} got no answer: ${(error as Error).message}. Check that the API of ${application.name} runs at ${api.baseUrl}.`,
            };
          }
          const text = await response.text();
          const json = (response.headers.get("content-type") ?? "").includes("json");
          const body = json && text !== "" ? (JSON.parse(text) as unknown) : text;
          // A call that reads is made again at once: what its body holds that changed is no value a test may expect.
          const again = READING_METHODS.has(call.method) ? await bodyOf(send) : undefined;
          const changing = again === undefined ? [] : changingPaths(body, again);
          const action = number();
          answers.set(action, body);
          const actor = actorOf(call, actors);
          if (actor !== undefined) actors.set(action, actor.account);
          // A sign-in writes nothing of its account; the first call that writes with what one answered is told whose data it changed.
          const shared = response.ok && WRITING_METHODS.includes(call.method) && actor?.signedIn === false && !told.has(actor.account);
          if (shared) told.add(actor.account);
          const location = locationOf(response.headers.get("location"), api.baseUrl);
          if (response.ok && (call.method === "POST" || call.method === "PUT"))
            for (const record of recordsOf(call.method, path, location, body)) created.add(record);
          if (response.ok && call.method === "DELETE") created.delete(path);
          access.whole?.(action, redact(body, secrets));
          const shown = JSON.stringify(body);
          const answered: Answered = {
            action,
            status: response.status,
            ...(location === undefined ? {} : { location }),
            body: shown.length > MAX_ANSWER_CHARACTERS ? `${shown.slice(0, MAX_ANSWER_CHARACTERS)}…` : body,
            ...(shown.length > MAX_ANSWER_CHARACTERS ? { truncated: true as const } : {}),
            ...(changing.length === 0 ? {} : { changing }),
            code: apiCallCode(call, action, json && text !== "", variable),
            ...(shared
              ? {
                  note: `This call wrote as the test account ${actor.account}, which every test signs in with: what it changed of the account itself, or of what the account is tied to, every test finds changed. Read again what the account gives, and put back what differs. Try what cannot be put back with an account you create, where the application lets one sign up.`,
                }
              : {}),
          };
          return redact(answered, secrets);
        },
      } satisfies ToolDefinition,
    ];
  });
}

/**
 * The body a call answers when it is made again, as the first was read: JSON parsed when it says so, its text otherwise;
 * none when it gets no answer, which tells nothing of what changes.
 */
async function bodyOf(send: () => Promise<Response>): Promise<unknown> {
  try {
    const response = await send();
    const text = await response.text();
    return (response.headers.get("content-type") ?? "").includes("json") && text !== "" ? (JSON.parse(text) as unknown) : text;
  } catch {
    return undefined;
  }
}

/** What the description of the tool says of the keys of the APIs that ask one: none when no API does. */
function keyed(apis: readonly NamedApi[]): string[] {
  const names = apis.filter((api) => api.key !== undefined).map((api) => api.name);
  return names.length === 0 ? [] : [`The key that ${names.join(", ")} asks of every call is sent by itself: never write it, nor its header.`];
}

/** A call without the header that carries the key its API asks, which the tool sends itself and no test writes. */
function withoutKey(call: ApiCall, api: NamedApi): ApiCall {
  if (api.key === undefined || call.headers === undefined) return call;
  const header = api.key.header.toLowerCase();
  return { ...call, headers: Object.fromEntries(Object.entries(call.headers).filter(([name]) => name.toLowerCase() !== header)) };
}

/** The header that carries the key an API asks of every call, read from the environment; none when it asks none. */
function keyHeader(api: NamedApi, env: ApiAccess["env"]): Record<string, string> {
  return api.key === undefined ? {} : { [api.key.header]: `${api.key.prefix ?? ""}${env[api.key.valueEnv] ?? ""}` };
}

/** The environment variable that holds a credential of a test account the call was checked to declare. */
function credentialVariable(accounts: readonly Account[], account: string, field: "username" | "password"): string {
  const declared = accounts.find((candidate) => candidate.name === account)!;
  return field === "username" ? declared.usernameEnv : declared.passwordEnv;
}

/**
 * The test account a call acts as: the one whose credentials it sends, which signs in, or else the one the answer it
 * reads a value of was got as. None for a call that names neither.
 */
function actorOf(call: ApiCall, actors: ReadonlyMap<number, string>): { readonly account: string; readonly signedIn: boolean } | undefined {
  const references = stringsOfCall(call)
    .flatMap(placeholdersOf)
    .map((written) => referenceOf(written)!);
  const account = references
    .map((reference) => (reference.kind === "credential" ? reference.account : actors.get(reference.action)))
    .find((name) => name !== undefined);
  return account === undefined ? undefined : { account, signedIn: references.some((reference) => reference.kind === "credential") };
}

/** Every string of a call a placeholder may be written in: its path, the values of its query and of its headers, and those of its body. */
function stringsOfCall(call: ApiCall): string[] {
  return [call.path, ...Object.values(call.query ?? {}), ...Object.values(call.headers ?? {}), ...stringsOf(call.body)];
}

/** The placeholders of a call that name no declared account, or no value of an earlier answer. */
function unknownPlaceholders(call: ApiCall, accounts: readonly Account[], answers: Answers): string[] {
  return stringsOfCall(call)
    .flatMap(placeholdersOf)
    .filter((written) => {
      const reference = referenceOf(written);
      if (reference === undefined) return true;
      if (reference.kind === "credential") return !accounts.some((account) => account.name === reference.account);
      return !answers.has(reference.action) || valueAt(answers.get(reference.action), reference.path) === undefined;
    });
}

/** Every string of a JSON value, however deep. */
function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(stringsOf);
  return [];
}

/** A text of a call with each placeholder replaced by what it stands for, to send. */
function resolved(text: string, accounts: readonly Account[], answers: Answers, env: ApiAccess["env"]): string {
  return replacePlaceholders(text, (written) => {
    const reference = referenceOf(written)!;
    if (reference.kind === "credential") return env[credentialVariable(accounts, reference.account, reference.field)] ?? "";
    return String(valueAt(answers.get(reference.action), reference.path));
  });
}

/** A JSON value with each string resolved. */
function deepResolved(value: unknown, resolve: (text: string) => string): unknown {
  if (typeof value === "string") return resolve(value);
  if (Array.isArray(value)) return value.map((item) => deepResolved(item, resolve));
  if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepResolved(item, resolve)]));
  return value;
}

/** Where a record created is, by its path relative to the address of the API. */
function locationOf(header: string | null, baseUrl: string): string | undefined {
  if (header === null) return undefined;
  const base = new URL(baseUrl);
  const at = new URL(header, base);
  const prefix = base.pathname.replace(/\/$/, "");
  return at.origin === base.origin && at.pathname.startsWith(prefix) ? at.pathname.slice(prefix.length) : at.href;
}

/**
 * The paths of the records a call created: where its answer says, under its path by each identifier its body gives, and,
 * for `PUT`, its path itself, the record it put there.
 */
function recordsOf(method: "POST" | "PUT", path: string, location: string | undefined, body: unknown): string[] {
  const identifiers =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? Object.entries(body)
          .filter(([key, value]) => IDENTIFIER.test(key) && (typeof value === "string" || typeof value === "number"))
          .map(([, value]) => `${path.replace(/\/$/, "")}/${String(value)}`)
      : [];
  return [...(location === undefined ? [] : [location]), ...identifiers, ...(method === "PUT" ? [path] : [])];
}
