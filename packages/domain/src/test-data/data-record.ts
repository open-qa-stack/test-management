/**
 * Where a record of an application stands, as the harness last saw it: one the application held before the agents
 * touched it, one an agent created, one an agent changed, or one an agent removed.
 */
export type DataRecordState = "native" | "created" | "changed" | "removed";

/** A test that relies on a record: the scenario its plan gave it, by its identifier and its title. */
export interface DataRecordUser {
  readonly scenario: string;
  readonly title: string;
}

/**
 * A record of an application the agents called its API on, as the harness keeps it from a run to the next: where it
 * stands, what last changed it, and the tests that rely on it.
 */
export interface DataRecord {
  /** The identifier of the application whose API holds it. */
  readonly application: string;
  /** What holds it, the part of the path before its identifier, such as `customers`. */
  readonly collection: string;
  /** Its identifier, as the path names it. */
  readonly identifier: string;
  readonly state: DataRecordState;
  /** The call that last created, changed or removed it, such as `PATCH /customers/c1`; none for a record only read. */
  readonly changedBy?: string;
  /** The tests whose scenario reads or opens it, in the order their plans were accepted. */
  readonly users: readonly DataRecordUser[];
  /** When the harness last saw it, as an ISO 8601 date. */
  readonly seenAt: string;
}
