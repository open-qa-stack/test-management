import type { SkippableStep } from "../run/run-entry.ts";
import type { DesignatedNode } from "../browsing/gesture.ts";
import type { TestLevel } from "../config/types.ts";

/**
 * Where a session is: `queued` once it is asked for, while it waits its turn, `running` while its agents
 * work, `completed` once the work ended, and `interrupted` when it stopped without ending. A client reads a
 * state it does not know as a session that no longer goes on.
 */
export type SessionState = "queued" | "running" | "completed" | "interrupted";

/** The verdict of a test, as the harness pronounces it. */
export type TestVerdict = "passed" | "failed" | "blocked" | "indeterminate" | "skipped" | "not_run";

/** The verdict of a test a session produced. */
export interface SessionTest {
  /** The test, as its runner names it. */
  readonly id: string;
  readonly verdict: TestVerdict;
  /** Why. */
  readonly reason: string;
}

/** What a session came to, once it is completed. */
export interface SessionResult {
  /**
   * How it ended: `answered` when the agents answered what was asked, which needed no test, `passed` when every
   * test passed, `failed` when one failed, `inconclusive` when one has no verdict of success or failure, `stopped`
   * when the work did not go to its end.
   */
  readonly outcome: "answered" | "passed" | "failed" | "inconclusive" | "stopped";
  /** How long the work took, in milliseconds. */
  readonly durationMs: number;
  /** How many requests it sent to the model. */
  readonly modelRequests: number;
  /** The branch of the test repository its tests were written on, when they were. */
  readonly branch?: string;
  /** The verdict of each test. */
  readonly tests: readonly SessionTest[];
}

/** A request made to the agents, and the work it opened. */
export interface Session {
  readonly id: string;
  /**
   * `map` for a session that maps the knowledge alone, writing no test, which a host opens itself once a source has no
   * card; left out for one that tests.
   */
  readonly purpose?: "map";
  /** What was asked, in the words of the person; left out when nothing was. */
  readonly request?: string;
  /** The environment the work targets, once it is known. */
  readonly environment?: string;
  /** What of the project the work is kept to; the whole project when left out. */
  readonly scope?: SessionScope;
  /** Whether its person asked to be questioned by the agents, before the arbiter answers in their place. */
  readonly interactive?: true;
  /** The browser of the instance the session was asked from, which its agents read again as they work; none for one asked otherwise. */
  readonly browser?: string;
  /** When the session was opened, as an ISO 8601 date. */
  readonly openedAt: string;
  /** When its last event happened, as an ISO 8601 date. */
  readonly lastEventAt: string;
  readonly state: SessionState;
  /** What it came to; present once it is completed. */
  readonly result?: SessionResult;
  /** Whether a person holds its agents between two actions, while it goes on. */
  readonly paused?: true;
  /** The steps a person asked to skip while it goes on, which its host obeys at once or at its next beat. */
  readonly skipped?: readonly SkippableStep[];
}

/** The sessions of a project, the latest first. */
export interface SessionList {
  readonly items: readonly Session[];
}

/** What a host asks for when a source has no card: a session that maps the knowledge, in an environment. */
export interface MappingOpening {
  readonly purpose: "map";
  /** The environment to map; the only one the project declares when left out. */
  readonly environment?: string;
}

/** What a person sends to open a session. */
export interface SessionOpening {
  /** What to test, in the words of the person. */
  readonly request: string;
  /** The environment to work against; the only one the project declares when left out. */
  readonly environment?: string;
  /** What of the project to keep the work to; the whole project when left out. */
  readonly scope?: SessionScope;
  /** Whether the agents question the person first, before the arbiter answers in their place; they do not when left out. */
  readonly interactive?: true;
  /** The identifier of a navigation the person recorded, to start from: the agents take it as the preamble of the tests and as context. */
  readonly recording?: string;
  /** The number of the step of that recording the person points at, which what they ask is about; the navigation whole when left out. */
  readonly step?: number;
  /**
   * A browser of the instance the person asks from: the agents are shown its page, and the element designated on it,
   * by its node in the generation the person saw, when one is. The session works in its environment unless another is named.
   */
  readonly browser?: { readonly id: string; readonly element?: DesignatedNode };
}

/**
 * What of the project a session keeps its work to: some of its applications, some domains of its knowledge, some levels
 * of the pyramid of tests. Each list left out, or empty, takes every one.
 */
export interface SessionScope {
  /** The identifiers of the applications the configuration declares. */
  readonly applications?: readonly string[];
  /** The identifiers of the domains of the knowledge, as the cartography names them. */
  readonly domains?: readonly string[];
  /** The levels of the pyramid of tests, among those the configuration asks for. */
  readonly levels?: readonly TestLevel[];
}

/** What a person sends to a session that is going on, to correct its direction. */
export interface SessionMessage {
  /** What the person says to the agents. */
  readonly text: string;
}

/** What the API answers once it took a message for a session. */
export interface MessageReceipt {
  /** The number of the message in the session, from 1: its delivery to an agent repeats it. */
  readonly number: number;
}
