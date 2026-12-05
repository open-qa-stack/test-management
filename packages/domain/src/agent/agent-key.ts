/** The agents that have a system prompt of their own, in the order they work. */
export const AGENT_KEYS = [
  "receptionist",
  "source-cartographer",
  "source-grouping",
  "domain-writer",
  "document-cartographer",
  "application-explorer",
  "cartography-orchestrator",
  "planner",
  "plan-reviewer",
  "writer",
  "coherence-reviewer",
  "code-reviewer",
  "arbiter",
  "failure-analyst",
] as const;

/**
 * An agent that has a system prompt of its own, by what it does: the receptionist that answers what a session asks
 * or has tests designed for it, the cartographer of source code, the
 * grouping of the elements of a source, the writer of the file of a domain, the cartographer of documents, the explorer
 * of an application, the orchestrator of the cartography, the planner of the tests, the reviewer of a plan, the writer
 * of a test, the reviewer of its coherence with its plan, the reviewer of its code, and the arbiter that answers the
 * questions of the others in place of the person, and the analyst that reads the tests that failed in a run.
 */
export type AgentKey = (typeof AGENT_KEYS)[number];
