import { randomUUID } from "node:crypto";
import type { Session, SessionMessage } from "@open-qa-stack/domain/sessions";
import { LocalMerge } from "./local-merge.ts";
import { harnessFolders } from "./harness-folders.ts";
import type { DesignedTests } from "./designed-tests.ts";
import type { RepositoryTests } from "../tests/repository-tests.ts";
import {
  CONFIG_FILE_NAME,
  isTerminal,
  MAX_LESSON,
  ReviewRefusedError,
  reviewRefusalOf,
  StaleVersionError,
  reviewStatusAfter,
  type ConfigurationQueries,
  type CorrectedTest,
  type LessonStorePort,
  type ReviewCorrection,
  type ReviewStatus,
  type SetAsideReason,
  type DecidedTest,
  type ReviewDecision,
  type SessionQueries,
  type DesignedProposal,
  type ReviewedTest,
  type ReviewQueue,
  type TestDecision,
  type TestDecisionStorePort,
  type TestProposal,
  type BlockCatalogStorePort,
  type UpdatedBlocks,
  UnknownProposalError,
  updatedBlocks,
  blockOrderRefusal,
  borrowedBlocks,
  followersOf,
  type BlockedProposal,
} from "@open-qa-stack/domain";

/** The sessions of the instance, as the review reads them, and resumes one to correct a test on a host that runs sessions. */
/** A test of the designs with where it stands, as the order of their blocks reads it. */
type Ordered = DesignedProposal & Pick<BlockedProposal, "status">;

export type ReviewSessions = Pick<SessionQueries, "sessions"> & { resume?(id: string, message: SessionMessage): Promise<Session> };

/**
 * Where a test stands, from what a person decided of it: a test whose correction was asked is in correction while the
 * session that corrects it goes on, and to review again once it ended.
 *
 * @param decision - What the person decided of it, when they did.
 * @param sessions - The sessions of the instance.
 * @returns Where it stands.
 */
function statusOf(decision: TestDecision | undefined, sessions: readonly Session[]): ReviewStatus {
  if (decision?.status !== "in_correction") return decision?.status ?? "in_review";
  const correcting = sessions.find((session) => session.id === decision.session);
  return correcting !== undefined && !isTerminal(correcting.state) ? "in_correction" : "in_review";
}

/** What the review works with. */
export interface TestReviewsOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, which lists none. */
  readonly repository: string | undefined;
  /** What tells the revision in force of the configuration, which names the state folder. */
  readonly configuration: ConfigurationQueries;
  /** What keeps what a person decided of each test. */
  readonly decisions: TestDecisionStorePort;
  /**
   * The sessions of the instance: none may run while a test enters the working branch, and the one that wrote a test is
   * resumed to correct it, by a host that runs sessions.
   */
  readonly sessions: ReviewSessions;
  /** The tests the designs wrote, as the database of the instance keeps them. */
  readonly designs: Pick<DesignedTests, "list">;
  /** The clock the decisions are dated by. */
  readonly now?: () => Date;
  /** What keeps the lessons a correction asked is kept as, when the person asks it. */
  readonly lessons?: Pick<LessonStorePort, "add">;
  /** Gives the identifier of such a lesson. */
  readonly newId?: () => string;
  /** The tests of the repository, read again once a test validated entered the working branch; none for a host that keeps none. */
  readonly tests?: Pick<RepositoryTests, "refresh">;
  /** The catalogue of the blocks, which tells how many tests follow a file of blocks an update changes; none by default. */
  readonly blocks?: Pick<BlockCatalogStorePort, "current">;
}

/**
 * The operation that lists the tests the agents wrote for a person to review, and tells what each holds. Whatever shows
 * them — the console through the API — calls it and holds no rule of its own.
 *
 * @remarks
 * The tests to review are those the designs wrote, as the database of the instance keeps them (`DesignedTests`): no
 * request reads the test repository. What a person decided of a test is kept by its identifier: a test validated has
 * entered the working branch and leaves the queue; one set aside stays listed with them; one whose correction was asked
 * is in correction while the session that corrects it goes on, and to review again once it ended, with what was asked.
 */
export class TestReviews {
  readonly #options: TestReviewsOptions & Required<Pick<TestReviewsOptions, "now" | "newId">>;

  /** @param options - The test repository, its configuration, what a person decided, the sessions and the tests the designs wrote. */
  constructor(options: TestReviewsOptions) {
    this.#options = { now: () => new Date(), newId: randomUUID, ...options };
  }

  /** @returns The tests to review and those set aside, the oldest design first, and how many of each. */
  async queue(): Promise<ReviewQueue> {
    const decided = await this.#decided();
    const sessions = await this.#options.sessions.sessions();
    const catalog = await this.#options.blocks?.current();
    const tests = (await this.#options.designs.list())
      .map((designed) => listed(designed, statusOf(decided.get(designed.id), sessions), decided.get(designed.id), changedBlocks(designed, catalog)))
      .filter((test) => test.status !== "validated");
    return {
      tests,
      counts: {
        inReview: tests.filter((test) => test.status !== "set_aside").length,
        setAside: tests.filter((test) => test.status === "set_aside").length,
        updates: tests.filter((test) => test.status !== "set_aside" && test.update === true).length,
      },
    };
  }

  /**
   * @param id - The identifier of a test the agents wrote.
   * @returns What a person reads to decide of it: its scenario, its runs, the remarks of the agents that reviewed it,
   * and the files its design wrote for it.
   * @throws UnknownProposalError when no design gave a test of the identifier.
   */
  async proposal(id: string): Promise<TestProposal> {
    const designed = (await this.#options.designs.list()).find((candidate) => candidate.id === id);
    if (designed === undefined) throw new UnknownProposalError(id);
    const decision = (await this.#decided()).get(id);
    const { base: _base, support: _support, ...proposal } = designed;
    const blocks = changedBlocks(designed, await this.#options.blocks?.current());
    const borrowed = borrowedBlocks(...(await this.#ordered(designed)));
    return {
      ...proposal,
      ...(blocks.length === 0 ? {} : { blocks }),
      ...(borrowed.length === 0 ? {} : { borrowed }),
      status: statusOf(decision, await this.#options.sessions.sessions()),
      version: decision?.version ?? 0,
      ...(decision === undefined ? {} : { decision }),
    };
  }

  /**
   * Keeps what a person decides of a test to review. A test validated enters the working branch of the test repository:
   * its file and those its design wrote for it are taken from the branch of its design and committed there, in the
   * checkout of the repository, which is left on that branch; nothing is pushed, and the tests are read again. A test set
   * aside stays out of it.
   *
   * @param id - The identifier of a test the agents wrote.
   * @param decision - To validate it, or to set it aside, with why.
   * @param read - The version of the test the person decided from; any when left out.
   * @returns The decision kept, and for a test validated, the branch it entered.
   * @throws UnknownProposalError when no design gave a test of the identifier.
   * @throws StaleVersionError when another decision was made of it since the version read.
   * @throws ReviewRefusedError when the test was decided already, when a session runs, or when the repository cannot take it now.
   */
  async decide(id: string, decision: ReviewDecision, read?: number): Promise<DecidedTest> {
    const designed = (await this.#options.designs.list()).find((candidate) => candidate.id === id);
    if (designed === undefined) throw new UnknownProposalError(id);
    const sessions = await this.#options.sessions.sessions();
    const current = (await this.#decided()).get(id);
    const status = statusOf(current, sessions);
    const version = this.#versionFrom(designed, current, status, read);
    if (reviewStatusAfter(decision.status === "validated" ? "validate" : "set_aside", status) === undefined)
      throw new ReviewRefusedError(reviewRefusalOf(designed.path, status));
    const at = this.#options.now().toISOString();
    if (decision.status === "set_aside") {
      const { remember, ...aside } = decision;
      const kept = { id, at, version: version + 1, ...aside };
      await this.#keep(designed, kept);
      await this.#asideWith(designed, aside.reason, at);
      // Kept as a lesson, the refusal is given to the agents that design the tests of the application from then on.
      if (remember === true)
        await this.#options.lessons?.add({
          id: this.#options.newId(),
          kind: "refusal",
          text: refusalLesson(designed.title, aside),
          application: designed.application,
          target: "design",
          active: true,
          at,
          test: id,
        });
      return { decision: kept };
    }
    if (sessions.some(({ state }) => state === "running" || state === "queued"))
      throw new ReviewRefusedError("A session runs or waits in the test repository: validate the test once it ended.");
    const refused = blockOrderRefusal(designed.path, borrowedBlocks(...(await this.#ordered(designed))));
    if (refused !== undefined) throw new ReviewRefusedError(refused);
    const reserved = [...(await harnessFolders(this.#options.configuration)), CONFIG_FILE_NAME];
    const { path, support, title } = designed;
    const entered = await new LocalMerge(this.#options.repository!).take(designed, [path, ...support], reserved, `test: keep ${title}`);
    const kept = { id, status: "validated" as const, at, version: version + 1 };
    await this.#keep(designed, kept);
    await this.#options.tests?.refresh();
    return { decision: kept, entered };
  }

  /** A test, and every test of the designs, as the order of their blocks reads them. */
  async #ordered(designed: DesignedProposal): Promise<[Ordered, Ordered[]]> {
    const decided = await this.#decided();
    const sessions = await this.#options.sessions.sessions();
    const all = (await this.#options.designs.list()).map((proposal) => ({ ...proposal, status: statusOf(decided.get(proposal.id), sessions) }));
    return [all.find(({ id }) => id === designed.id)!, all];
  }

  /**
   * Sets aside with a test the tests still to review that use a block created for it: the block never enters the
   * repository, and they cannot without it. Each keeps the reason, with a note that names the block.
   */
  async #asideWith(designed: DesignedProposal, reason: SetAsideReason, at: string): Promise<void> {
    const [aside, all] = await this.#ordered(designed);
    for (const { id, block } of followersOf(aside, all)) {
      const follower = all.find((proposal) => proposal.id === id)!;
      const current = (await this.#decided()).get(id);
      const note = `Set aside with "${designed.title}", which proposed the block ${block} it uses.`;
      await this.#keep(follower, { id, status: "set_aside", at, version: (current?.version ?? 0) + 1, reason, note });
    }
  }

  /**
   * Puts a test set aside back in review, as it was: the decision made of it is forgotten, and it waits for a new one.
   *
   * @param id - The identifier of a test the agents wrote.
   * @param read - The version of the test the person decided from; any when left out.
   * @throws UnknownProposalError when no design gave a test of the identifier.
   * @throws StaleVersionError when another decision was made of it since the version read.
   * @throws ReviewRefusedError when the test is not set aside: in review already, or validated, which its branch keeps.
   */
  async restore(id: string, read?: number): Promise<void> {
    const designed = (await this.#options.designs.list()).find((candidate) => candidate.id === id);
    if (designed === undefined) throw new UnknownProposalError(id);
    const current = (await this.#decided()).get(id);
    const status = statusOf(current, await this.#options.sessions.sessions());
    const version = this.#versionFrom(designed, current, status, read);
    if (reviewStatusAfter("restore", status) === undefined) throw new ReviewRefusedError(reviewRefusalOf(designed.path, status));
    if (!(await this.#options.decisions.drop(id, version))) await this.#stale(designed, version);
  }

  /**
   * Asks the session that wrote a test to review to correct it, as the person says: the session is resumed with what
   * they ask, and its agents repair the test in its own file on the branch of its design, keeping to its scenario. The
   * test is in correction while the session goes on, and to review again once it ended.
   *
   * @param id - The identifier of a test the agents wrote.
   * @param correction - What the person asks to change, and whether it is kept as a lesson for the design of the tests of the application of the test.
   * @param read - The version of the test the person decided from; any when left out.
   * @returns The decision kept, and the session resumed.
   * @throws UnknownProposalError when no design gave a test of the identifier.
   * @throws StaleVersionError when another decision was made of it since the version read.
   * @throws ReviewRefusedError when the test is not in review, when no session of the instance wrote it, or when that
   * session still goes on.
   */
  async correct(id: string, correction: ReviewCorrection, read?: number): Promise<CorrectedTest> {
    const designed = (await this.#options.designs.list()).find((candidate) => candidate.id === id);
    if (designed === undefined) throw new UnknownProposalError(id);
    const { path, title, application, branch, designedAt } = designed;
    const sessions = await this.#options.sessions.sessions();
    const current = (await this.#decided()).get(id);
    const status = statusOf(current, sessions);
    const version = this.#versionFrom(designed, current, status, read);
    if (reviewStatusAfter("correct", status) === undefined) throw new ReviewRefusedError(reviewRefusalOf(path, status));
    // The sessions are listed the latest first: the one that wrote the design last is the one that goes on with its branch.
    // A session that wrote several designs tells the branch of its last one: one of the others was produced while it ran.
    const writer =
      sessions.find((session) => session.result?.branch === branch) ??
      sessions.find((session) => session.openedAt <= designedAt && designedAt <= session.lastEventAt);
    if (writer === undefined) throw new ReviewRefusedError(`No session of this instance wrote the test ${path}: open one that asks to fix it, in your words.`);
    if (!isTerminal(writer.state))
      throw new ReviewRefusedError(`The session ${writer.id} that wrote the test ${path} still goes on: ask for the correction once it ended.`);
    const text = [
      `Fix the test ${path}, "${title}", which a person reviewed and asks to correct.`,
      "Repair it in its own file, keeping to its scenario, and run it again.",
      `What the person asks:\n${correction.instruction}`,
    ].join(" ");
    const session = await this.#options.sessions.resume!(writer.id, { text });
    const at = this.#options.now().toISOString();
    const decision = { id, status: "in_correction" as const, at, instruction: correction.instruction, session: writer.id, version: version + 1 };
    await this.#keep(designed, decision);
    // Kept as a lesson, the instruction is given to the agents that design the tests of the application from then on.
    if (correction.remember === true)
      await this.#options.lessons?.add({
        id: this.#options.newId(),
        kind: "correction",
        text: correction.instruction,
        application,
        target: "design",
        active: true,
        at,
        test: id,
      });
    return { decision, session };
  }

  /** What a person decided, by test. */
  /**
   * The version of what was decided of a test, which a decision goes on from.
   *
   * @throws StaleVersionError when it is not the version the person read, when they read one.
   */
  #versionFrom(designed: DesignedProposal, current: TestDecision | undefined, status: ReviewStatus, read: number | undefined): number {
    const version = current?.version ?? 0;
    if (read !== undefined && read !== version) throw new StaleVersionError(`The test ${designed.path} is ${STATUS_WORDS[status]}`, read, version);
    return version;
  }

  /**
   * Keeps a decision, provided none was kept of the test since the version it goes on from.
   *
   * @throws StaleVersionError when one was.
   */
  async #keep(designed: DesignedProposal, decision: TestDecision): Promise<void> {
    if (!(await this.#options.decisions.set(decision))) await this.#stale(designed, decision.version - 1);
  }

  /** Raises that another decision of a test was kept since the version a decision went on from, with where it stands now. */
  async #stale(designed: DesignedProposal, read: number): Promise<never> {
    const current = (await this.#decided()).get(designed.id);
    const status = statusOf(current, await this.#options.sessions.sessions());
    throw new StaleVersionError(`The test ${designed.path} is ${STATUS_WORDS[status]}`, read, current?.version ?? 0);
  }

  async #decided(): Promise<Map<string, TestDecision>> {
    return new Map((await this.#options.decisions.list()).map((decision) => [decision.id, decision]));
  }
}

/** Where a test stands, as a sentence says it. */
const STATUS_WORDS: Readonly<Record<ReviewStatus, string>> = {
  in_review: "in review",
  in_correction: "being corrected",
  validated: "validated",
  set_aside: "set aside",
};

/** A test of a design as the queue lists it, with where it stands and the version of what a person decided of it. */
function listed(designed: DesignedProposal, status: ReviewStatus, decision: TestDecision | undefined, blocks: readonly UpdatedBlocks[]): ReviewedTest {
  const { id, path, title, application, domain, feature, level, kind, branch, designedAt, verdict, runs, reviewed, remarkCount, update, newBlocks } = designed;
  return {
    id,
    path,
    title,
    application,
    domain,
    feature,
    level,
    kind,
    branch,
    designedAt,
    verdict,
    runs,
    reviewed,
    remarkCount,
    status,
    version: decision?.version ?? 0,
    ...(update === undefined ? {} : { update }),
    ...(blocks.length === 0 ? {} : { blocks }),
    ...(newBlocks === undefined ? {} : { newBlocks }),
  };
}

/** The files of blocks an update changes, with how many tests follow each; none for a new test, which creates its blocks. */
function changedBlocks({ update, support }: DesignedProposal, catalog: Parameters<typeof updatedBlocks>[1]): UpdatedBlocks[] {
  return update === true ? updatedBlocks(support, catalog) : [];
}

/** Why a person set a test aside, as the agents that design read it. */
const REFUSED_FOR: Readonly<Record<SetAsideReason, string>> = {
  covered: "another test already verifies it",
  out_of_scope: "it is out of the scope of the tests",
  wrong_oracle: "what it expects is not what the application should do",
  wrong_level: "it is not at the right level of the pyramid of tests",
};

/**
 * The lesson a test set aside leaves: not to propose its scenario again, and why, in the words of the person too.
 *
 * @param title - The title of the scenario of the test.
 * @param aside - Why the person set it aside, and what they added.
 * @returns The lesson, within the longest a lesson may be.
 */
function refusalLesson(title: string, aside: Omit<Extract<ReviewDecision, { status: "set_aside" }>, "remember">): string {
  const covered = aside.coveredBy === undefined ? "" : ` (${aside.coveredBy})`;
  const note = aside.note === undefined ? "" : ` ${aside.note}`;
  const text = `Do not propose again the scenario "${title}": ${REFUSED_FOR[aside.reason]}${covered}.${note}`;
  return text.length <= MAX_LESSON ? text : `${text.slice(0, MAX_LESSON - 1)}…`;
}
