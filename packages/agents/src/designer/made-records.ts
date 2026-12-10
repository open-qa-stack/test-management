import type { Refusal } from "./refusal.ts";

/** The code of the gate that refuses a scenario relying on a record the run itself created. */
export const PLAN_RUN_DATA = "PLAN-RUN-DATA";

/** The key of an identifier, such as `id` or `customerId`. */
const IDENTIFIER = /^(?:id|.+Id)$/;
/** An identifier made of digits alone: too short a text to be looked for outside a path. */
const DIGITS = /^\d+$/;

/** A call of an API that may have created a record, as the watch of a session saw it. */
export interface MakingCall {
  /** The session that made it: what it is compared by, and nothing else. */
  readonly session: object;
  /** Its number among the actions of its session. */
  readonly action: number;
  readonly method: string;
  /** Its path, placeholders kept. */
  readonly path: string;
  readonly status: number;
  /** What it sent, its query and its body. */
  readonly sent: readonly unknown[];
  /** The body it answered, as JSON parsed. */
  readonly body: unknown;
}

/** A record a call of an API created since the run started. */
export interface MadeRecord {
  /** The session whose call created it. */
  readonly session: object;
  /** The number of that call among the actions of its session. */
  readonly action: number;
  /** What holds it, as the path of the call that created it ends: `policies` for `POST /customers/7/policies`. */
  readonly collection: string;
  /** The key of the answer that holds its identifier, such as `policyId`. */
  readonly field: string;
  /** Its identifier, as a text. */
  readonly identifier: string;
}

/** What a scenario relies on, as far as the records of the run go. */
export interface RelyingScenario {
  readonly id: string;
  /** The session that plans it. */
  readonly session: object;
  /** The actions it cites, each with the texts that may name a record: an address, a path, a value typed or sent. */
  readonly actions: readonly { readonly number: number; readonly told: string; readonly texts: readonly string[] }[];
  /** The values of its data. */
  readonly data: readonly string[];
  /** Whether the harness writes its code from its calls as they were made: a record it creates is then named by a value of the answer, never by its identifier. */
  readonly api: boolean;
  /** The tool that calls the API of its application. */
  readonly tool: string;
}

/**
 * The records the calls of the agents created since a run started, shared by every session of the run.
 *
 * @remarks
 * An agent that explores creates records to see what the application does with them, and the tests the run writes
 * create more. None of them was in the application before the run, and none is there once its data are put back: a
 * test that reads one by its identifier passes during the run and fails at the next. The register keeps each record a
 * successful `POST` answered an identifier for, whether an agent called the API or the page it acted on did, and a plan
 * is refused a scenario that names one it does not create. A record a test created while it ran is not known here: only
 * what the agents did is.
 */
export class MadeRecords {
  readonly #records: MadeRecord[] = [];

  /**
   * Keeps the records a call created: one for each identifier at the root of the body a successful `POST` answered
   * that the call did not give itself, in its path or in what it sent.
   *
   * @param call - The call.
   */
  public note(call: MakingCall): void {
    const { session, action, body } = call;
    if (call.method.toUpperCase() !== "POST" || call.status >= 400 || typeof body !== "object" || body === null || Array.isArray(body)) return;
    const collection = collectionOf(call.path);
    if (collection === undefined) return;
    // An identifier the call gave itself, in its path or in what it sent, is that of a record that was there before it.
    const sent = new Set([...call.path.split(/[/?&=]/), ...call.sent.flatMap(scalarsOf)]);
    for (const [field, value] of Object.entries(body)) {
      if (!IDENTIFIER.test(field) || (typeof value !== "string" && typeof value !== "number")) continue;
      const identifier = String(value);
      if (identifier !== "" && !sent.has(identifier)) this.#records.push({ session, action, collection, field, identifier });
    }
  }

  /** @returns The identifier of each record the calls of the run created, in the order they were noted. */
  public identifiers(): string[] {
    return this.#records.map((record) => record.identifier);
  }

  /**
   * The records a call of a session created.
   *
   * @param session - The session.
   * @param action - The number of the call among its actions.
   * @returns The records, in the order of the answer.
   */
  public createdBy(session: object, action: number): MadeRecord[] {
    return this.#records.filter((record) => record.session === session && record.action === action);
  }

  /**
   * What the gate refuses in a scenario: a record of the run it names without creating it.
   *
   * @remarks
   * A scenario of the screens that cites the call that created the record creates its own: the agent that writes its
   * test reads the identifier from the answer. A scenario of an API never names a record of the run by its identifier,
   * since the harness writes its calls as they were made.
   *
   * @param scenario - The scenario.
   * @returns One refusal for each record, with what to do.
   */
  public refusals(scenario: RelyingScenario): Refusal[] {
    const cited = new Set(scenario.actions.map((action) => action.number));
    const refused = new Map<MadeRecord, string>();
    for (const record of this.#records) {
      const own = record.session === scenario.session;
      if (own && cited.has(record.action) && !scenario.api) continue;
      const action = scenario.actions.find(({ texts }) => texts.some((text) => names(text, record)));
      const where = action?.told ?? (scenario.data.some((value) => names(value, record)) ? "gives in its data a value" : undefined);
      if (where !== undefined) refused.set(record, where);
    }
    return [...refused].map(([record, where]) => {
      const { collection, identifier, field, action } = record;
      const own = record.session === scenario.session;
      const made = own ? `the call ${action} created while you explored` : "an earlier session of this run created";
      const create = own ? `cite the call ${action} in a step before` : `create one with ${scenario.tool}, and cite that call in a step before`;
      const number = own ? action : "N";
      const then = scenario.api
        ? `then make the call again with a path that names the record by a value of that answer, such as ${collection}/{{${number}.${field}}}`
        : "so that its test creates the record it then opens or reads";
      return {
        code: PLAN_RUN_DATA,
        message: `scenario ${scenario.id} ${where} that names ${collection}/${identifier}, a record ${made}: the application did not hold it before this run, and a later run does not find it. Make the scenario create its own: ${create}, ${then}; or rely on a record the application held before the run.`,
      };
    });
  }
}

/** What holds the record a call creates: the last part of its path that is no placeholder, its query left out. */
function collectionOf(path: string): string | undefined {
  return path
    .split("?")[0]!
    .split("/")
    .findLast((part) => part !== "" && !part.includes("{{"));
}

/** Every text and number of a JSON value, however deep, as texts. */
function scalarsOf(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") return [String(value)];
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(scalarsOf);
  return [];
}

/**
 * Whether a text names a record: it holds its collection then its identifier as two parts of a path, or, for an
 * identifier that is not a number alone, it is that identifier.
 */
function names(text: string, { collection, identifier }: MadeRecord): boolean {
  if (!DIGITS.test(identifier) && text === identifier) return true;
  const parts = text.split(/[?#]/)[0]!.split("/");
  return parts.some((part, at) => part === collection && parts[at + 1] === identifier);
}
