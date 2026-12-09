import type { DataRecord, DataRecordState, DataRecordUser } from "@open-qa-stack/domain";

/** A part of a path that names a record: it holds a digit, as the identifiers the APIs give do. */
const IDENTIFIER = /\d/;

/** A record named in a path: what holds it and its identifier. */
export interface RecordReference {
  readonly collection: string;
  readonly identifier: string;
}

/** A call of an API an agent made, as the ledger reads it. */
export interface LedgerCall {
  /** The application whose API it called. */
  readonly application: string;
  readonly method: string;
  /** Its path, its query included, placeholders kept. */
  readonly path: string;
  readonly status: number;
  /** The records it created, as the register of the run noted them. */
  readonly created: readonly RecordReference[];
}

/** What of a scenario relies on records: the address or the path of each action it cites, by application. */
export interface LedgerScenario {
  readonly id: string;
  readonly title: string;
  readonly cited: readonly { readonly application: string; readonly path: string }[];
}

/**
 * The records named in a path: each part that holds a digit, after a part that holds none, such as `customers/c1` in
 * `/customers/c1/policies`. A placeholder of the answer of another call, `{{3.id}}`, names none: the record is that
 * call's.
 *
 * @param path - The path, or the address of a page.
 * @returns The records, in the order of the path.
 */
export function recordsOf(path: string): RecordReference[] {
  const parts = path
    .replace(/^[a-z]+:\/\/[^/]+/i, "")
    .split(/[?#]/)[0]!
    .split("/");
  return parts.flatMap((part, at) => {
    const collection = parts[at - 1];
    if (at === 0 || collection === undefined || collection === "" || IDENTIFIER.test(collection) || collection.includes("{{")) return [];
    return IDENTIFIER.test(part) && !part.includes("{{") ? [{ collection, identifier: decodeURIComponent(part) }] : [];
  });
}

/**
 * The records of the applications the agents called an API on, from a run to the next: where each stands, what last
 * changed it, and the tests that rely on it.
 *
 * @remarks
 * A record a call reads that the ledger does not know was there before: it is native. A record a successful `POST`
 * answered is created, and a successful `PUT` or `PATCH` changes the record its path ends on, a `DELETE` removes it.
 * The scenarios of each plan accepted rely on the records their actions name, in a path or in the address of a page.
 * An agent that changes or removes a record tests rely on, or adds one under it, is warned as its call answers: it puts
 * it back, or works on a record it creates. A record named by letters alone is not told apart from a part of a path.
 */
export class RecordLedger {
  readonly #records = new Map<string, DataRecord>();
  /** The keys of the records this run saw or changed, which it keeps. */
  readonly #touched = new Set<string>();
  readonly #now: () => Date;

  /**
   * @param known - The records the runs before kept.
   * @param now - The clock; the system clock by default.
   */
  public constructor(known: readonly DataRecord[] = [], now: () => Date = () => new Date()) {
    this.#now = now;
    for (const record of known) this.#records.set(keyOf(record.application, record), record);
  }

  /**
   * Notes what a call did to the records it names, and tells the agent what it did to those tests rely on.
   *
   * @param call - The call.
   * @returns The warning for the agent, when the call changed, removed or added under a record tests rely on.
   */
  public observe(call: LedgerCall): string | undefined {
    if (call.status >= 400) return undefined;
    const method = call.method.toUpperCase();
    const named = recordsOf(call.path);
    const done = `${method} ${call.path.split("?")[0]}`;
    for (const reference of named) this.#seen(call.application, reference);
    for (const reference of call.created) this.#set(call.application, reference, "created", done);
    const target = named.at(-1);
    if (target === undefined || method === "GET" || method === "HEAD") return undefined;
    if (method === "POST") return this.#warning(call.application, target, `${done} adds a record under`);
    const before = this.#records.get(keyOf(call.application, target))!;
    const state: DataRecordState = method === "DELETE" ? "removed" : before.state === "created" ? "created" : "changed";
    this.#set(call.application, target, state, done);
    return this.#warning(call.application, target, `${done} ${method === "DELETE" ? "removes" : "changes"}`);
  }

  /**
   * Notes the records a scenario of a plan accepted relies on: those the addresses and the paths of its actions name.
   * A scenario planned again relies on those of its last plan alone.
   *
   * @param scenario - The scenario.
   */
  public use(scenario: LedgerScenario): void {
    for (const [key, record] of this.#records)
      if (record.users.some((user) => user.scenario === scenario.id)) {
        this.#records.set(key, { ...record, users: record.users.filter((user) => user.scenario !== scenario.id) });
        this.#touched.add(key);
      }
    const user: DataRecordUser = { scenario: scenario.id, title: scenario.title };
    for (const { application, path } of scenario.cited)
      for (const reference of recordsOf(path)) {
        const record = this.#seen(application, reference);
        // A record an agent created is gone once the data are put back: the gates refuse a scenario that relies on one.
        if (record.state === "created" || record.users.some((other) => other.scenario === scenario.id)) continue;
        this.#records.set(keyOf(application, reference), { ...record, users: [...record.users, user] });
      }
  }

  /** @returns The records this run saw or changed, as they stand now, to keep for the runs after. */
  public changes(): DataRecord[] {
    return [...this.#touched].map((key) => this.#records.get(key)!);
  }

  /** The record of a reference, noted native when the ledger did not know it, and seen now. */
  #seen(application: string, reference: RecordReference): DataRecord {
    const key = keyOf(application, reference);
    const known = this.#records.get(key);
    const record: DataRecord = { ...(known ?? { application, ...reference, state: "native", users: [] }), seenAt: this.#now().toISOString() };
    this.#records.set(key, record);
    this.#touched.add(key);
    return record;
  }

  /** Sets where a record stands, and the call that put it there. */
  #set(application: string, reference: RecordReference, state: DataRecordState, changedBy: string): void {
    const record = this.#seen(application, reference);
    this.#records.set(keyOf(application, reference), { ...record, state, changedBy });
  }

  /** The warning of a call on a record tests rely on; none for a record no test relies on. */
  #warning(application: string, reference: RecordReference, done: string): string | undefined {
    const { users } = this.#records.get(keyOf(application, reference))!;
    if (users.length === 0) return undefined;
    const titles = users.map((user) => `"${user.title}"`).join(", ");
    return `${done} ${reference.collection}/${reference.identifier}, which ${users.length === 1 ? "the test" : "the tests"} ${titles} ${users.length === 1 ? "relies" : "rely"} on: ${users.length === 1 ? "it" : "they"} may fail at the next run. Put the record back as it was before your session ends, or work on a record you create.`;
  }
}

/** The key of a record of an application. */
function keyOf(application: string, { collection, identifier }: RecordReference): string {
  return JSON.stringify([application, collection, identifier]);
}
