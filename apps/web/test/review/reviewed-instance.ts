import type { ReviewDecision, ReviewQueue, TestProposal } from "@open-qa-stack/domain/sessions";
import type { Api } from "../built-console.ts";
import { ConfiguredInstance } from "../configuration/configured-instance.ts";
import { POLICY, PROPOSAL, QUEUE } from "./review-fixture.ts";

/** The API of an instance whose agents wrote the tests of the fixtures for a person to review, beside the configuration and the sessions of a configured instance. */
export class ReviewedInstance {
  /** The configuration and the sessions of the instance. */
  public readonly configured = new ConfiguredInstance();

  /** The queue of the review. */
  public queue: ReviewQueue = QUEUE;

  /** Whether the queue cannot be read. */
  public unread = false;

  /** What a person reads of each test of the queue, by its identifier. */
  public readonly proposals = new Map<string, TestProposal>([
    [PROPOSAL.id, PROPOSAL],
    [POLICY.id, { ...PROPOSAL, ...POLICY }],
  ]);

  /** The decisions the console sent, in order, each with the test it is of and the version it was made from. */
  public readonly decisions: { readonly id: string; readonly decision: ReviewDecision; readonly version: number }[] = [];

  /** Whether the working branch takes a test validated by a commit, or had it already. */
  public committed = true;

  /** The code the instance refuses the next decision with, once; none to take it. */
  public refusal: string | undefined;

  /** The corrections the console asked, in order, each with the test it is of. */
  public readonly corrections: { readonly id: string; readonly instruction: string }[] = [];

  /** The tests the console put back in review, in order. */
  public readonly restored: string[] = [];

  /** The refusal the test asked for, once: none to take what is asked. */
  #refused(): { status: number; body: string } | undefined {
    const refusal = this.refusal;
    this.refusal = undefined;
    return refusal === undefined ? undefined : { status: 409, body: JSON.stringify({ code: refusal, detail: "No." }) };
  }

  /** Keeps the queue with the tests it now has, counted. */
  #queued(tests: ReviewQueue["tests"]): void {
    this.queue = {
      tests,
      counts: {
        inReview: tests.filter(({ status }) => status === "in_review").length,
        setAside: tests.filter(({ status }) => status === "set_aside").length,
        updates: tests.filter(({ status, update }) => status === "in_review" && update === true).length,
      },
    };
  }

  /** Answers a decision: refused once when the test asks it; otherwise kept, the test leaving the view it was in. */
  #decided(id: string, body: string): { status: number; body: string } {
    const refused = this.#refused();
    if (refused !== undefined) return refused;
    const { version, ...decision } = JSON.parse(body) as ReviewDecision & { version: number };
    this.decisions.push({ id, decision, version });
    this.#queued(
      this.queue.tests.flatMap((test) => (test.id !== id ? [test] : decision.status === "validated" ? [] : [{ ...test, status: "set_aside" as const }])),
    );
    const kept = { id, at: "2026-11-27T10:00:00.000Z", ...decision };
    return {
      status: 200,
      body: JSON.stringify(decision.status === "validated" ? { decision: kept, entered: { branch: "main", committed: this.committed } } : { decision: kept }),
    };
  }

  /** Asks for the correction of a test: refused once when the test asks it; otherwise the session that corrects it is resumed. */
  #corrected(id: string, body: string): { status: number; body: string } {
    const refused = this.#refused();
    if (refused !== undefined) return refused;
    const { instruction } = JSON.parse(body) as { instruction: string };
    this.corrections.push({ id, instruction });
    const session = { id: "s9", openedAt: "2026-11-27T09:00:00.000Z", lastEventAt: "2026-11-27T10:00:00.000Z", state: "running" };
    return {
      status: 200,
      body: JSON.stringify({ decision: { id, status: "in_correction", at: "2026-11-27T10:00:00.000Z", instruction, session: "s9" }, session }),
    };
  }

  /** Puts a test set aside back in review: refused once when the test asks it; otherwise it goes back among the new tests. */
  #restored(id: string): { status: number; body: string } {
    const refused = this.#refused();
    if (refused !== undefined) return refused;
    this.restored.push(id);
    this.#queued(this.queue.tests.map((test) => (test.id === id ? { ...test, status: "in_review" as const } : test)));
    return { status: 204, body: "" };
  }

  public readonly api: Api = (request) => {
    const decided = /^\/api\/reviews\/([^/]+)\/decision$/.exec(request.path)?.[1];
    if (decided !== undefined && request.method === "PUT") return this.#decided(decided, request.body!);
    if (decided !== undefined && request.method === "DELETE") return this.#restored(decided);
    const corrected = /^\/api\/reviews\/([^/]+)\/correction$/.exec(request.path)?.[1];
    if (corrected !== undefined) return this.#corrected(corrected, request.body!);
    if (request.path === "/api/reviews")
      return this.unread ? { status: 503, body: JSON.stringify({ code: "unavailable" }) } : { status: 200, body: JSON.stringify(this.queue) };
    const id = /^\/api\/reviews\/([^/]+)$/.exec(request.path)?.[1];
    if (id !== undefined) {
      const proposal = this.proposals.get(id);
      if (proposal === undefined) return { status: 404, body: JSON.stringify({ code: "unknown_proposal" }) };
      // A test set aside says why, as the instance kept it.
      const decision = this.restored.includes(id) ? undefined : this.decisions.findLast((decided) => decided.id === id)?.decision;
      const told =
        decision?.status === "set_aside" ? { ...proposal, status: "set_aside", decision: { id, at: "2026-11-27T10:00:00.000Z", ...decision } } : proposal;
      return { status: 200, body: JSON.stringify(told) };
    }
    return this.configured.api(request);
  };
}
