import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vitest";
import { planFileText, type DesignedTest } from "@open-qa-stack/agents";
import {
  MAX_LESSON,
  MAX_SET_ASIDE_NOTE,
  ReviewRefusedError,
  StaleVersionError,
  UnknownProposalError,
  type Block,
  type OqasConfig,
  type PlannedScenario,
  type TestDecisionStorePort,
} from "@open-qa-stack/domain";
import { DesignedTests, TestReviews, type RepositoryTests, type ReviewSessions } from "../src/index.ts";
import type { Session } from "@open-qa-stack/domain/sessions";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryTestDecisionStore } from "./support/memory-test-decision-store.ts";
import { MemoryLessonStore } from "./support/memory-lesson-store.ts";
import { MemoryReviewCatalogStore } from "./support/memory-review-catalog-store.ts";

/** The sessions of an instance where none runs. */
const IDLE = { sessions: () => Promise.resolve([]) };

const DOCUMENT = {
  formatVersion: 1,
  applications: [],
  knowledge: [],
  model: { mode: "local", baseUrl: "http://127.0.0.1:9/v1", model: "m" },
} as unknown as OqasConfig;

/** The identifiers the tests of the designs bear. */
const LIST = "11111111-1111-4111-8111-111111111111";
const OPEN = "22222222-2222-4222-8222-222222222222";
const KEPT = "55555555-5555-4555-8555-555555555555";
const FOLDER = "apps/shop/tests/orders/listing";

const git = (root: string, ...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8" });

/** A scenario of a plan, of the orders of the shop. */
const scenario = (id: string, title: string): PlannedScenario => ({
  id,
  title,
  intent: `Verify that ${title.toLowerCase()}.`,
  kind: "functional",
  level: "functional",
  case: "nominal",
  effect: "read",
  application: "shop",
  domain: "orders",
  feature: "listing",
  sources: [{ source: "order-specs", item: "Orders" }, { source: "shop" }],
  data: [],
  steps: [{ action: "Open the orders", code: [], expects: [{ result: "The orders show", shows: ["Orders"], absent: [], elements: [] }] }],
});

/** A test a design kept, classed as given. */
const designed = (id: string, kept: string, extra: Partial<DesignedTest> = {}): DesignedTest => ({
  path: `${FOLDER}/${id}.spec.ts`,
  scenario: id,
  verdict: kept === "passed" ? "passed" : "failed",
  classes: [
    {
      at: "2026-11-27T09:00:00.000Z",
      class: kept as DesignedTest["classes"][number]["class"],
      origin: { by: "harness", check: "run_test" },
      reason: `Classed ${kept}.`,
    },
  ],
  runs: [{ verdict: "failed" }, { verdict: "passed" }],
  ...extra,
});

/** Writes a file of the test repository, its folders first. */
function written(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/**
 * A test repository with one design on its branch: a test of the orders that passed, one that opens an order and was
 * reviewed, a page object they rely on, and a test kept unfinished; the state and the plan in the state folder.
 */
/** The block the design created for the test listing the orders, which the test opening an order uses. */
const CART = { application: "shop", name: "openCart", title: "Open the cart", path: "apps/shop/blocks/cart.ts", reason: "No block opens the cart." };

function repository(updated = false, blocks = false): string {
  const root = mkdtempSync(join(tmpdir(), "oqas-reviews-"));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "maintainer@example.com");
  git(root, "config", "user.name", "Maintainer");
  written(root, "package.json", "{}\n");
  // A test the repository had before the design, which the design rewrote.
  if (updated) written(root, `${FOLDER}/list-orders.spec.ts`, `test("List the orders", { tag: ["@oqas-id-${LIST}"] }, async () => {\n  // before\n});\n`);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "chore: start");
  const base = git(root, "rev-parse", "HEAD").trim();
  git(root, "switch", "-q", "-c", "oqas/design-20261127T090000Z");
  written(root, `${FOLDER}/list-orders.spec.ts`, `test("List the orders", { tag: ["@oqas-id-${LIST}"] }, async () => {});\n`);
  written(root, `${FOLDER}/open-order.spec.ts`, `test("Open an order", { tag: ["@oqas-id-${OPEN}"] }, async () => {});\n`);
  written(root, `${FOLDER}/half-done.spec.ts`, `test("Half done", { tag: ["@oqas-id-33333333-3333-4333-8333-333333333333"] }, async () => {});\n`);
  written(root, "apps/shop/pages/orders-page.ts", "export class OrdersPage {}\n// Its rows.\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "test: add 3 generated Playwright tests");
  git(root, "switch", "-q", "main");
  const plan = ".oqas/designs/design-20261127T090000Z.plan.md";
  const opening = scenario("open-order", "An order opens");
  const scenarios = [
    scenario("list-orders", "The orders are listed"),
    blocks ? { ...opening, applications: ["shop", "desk"] } : opening,
    scenario("half-done", "Half done"),
  ];
  written(root, plan, planFileText({ formatVersion: 2, design: "design-20261127T090000Z", environment: "local", scenarios }));
  const tests = [
    designed("list-orders", "passed", blocks ? { createdBlocks: [CART] } : {}),
    designed("open-order", "failing-application", {
      ...(blocks ? { blocks: ["shop/openCart", "shop/signIn"] } : {}),
      review: { at: "2026-11-27T09:01:00.000Z", findings: [{ where: "step 1", what: "It does not check the total." }] },
      quality: {
        at: "2026-11-27T09:02:00.000Z",
        findings: [
          { where: "line 3", what: "Use a role.", rule: "PW-LOC-01", concerns: "test" },
          { where: "step 2", what: "Name the step after what it does.", concerns: "test" },
        ],
      },
    }),
    designed("half-done", "unfinished"),
  ];
  const state = {
    formatVersion: 4,
    producedAt: "2026-11-27T09:00:00.000Z",
    environment: "local",
    brief: "The orders.",
    plan,
    branch: "oqas/design-20261127T090000Z",
    base,
    tests,
    // The tests that use a block the design changed ran again once it was over.
    blockReplay: { blocks: ["apps/shop/blocks/orders.ts"], tests: [{ path: `${FOLDER}/list-orders.spec.ts`, verdict: "failed", failedStep: "1. Open" }] },
  };
  written(root, ".oqas/designs/design-20261127T090000Z.json", JSON.stringify(state));
  return root;
}

/** The store of a configuration in force. */
async function configured(): Promise<MemoryConfigurationStore> {
  const configuration = new MemoryConfigurationStore();
  await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
  return configuration;
}

/**
 * The review of the tests the designs of a repository wrote, which reads them from the repository at each call: what the
 * designs are kept as is what `DesignedTests` is tested for.
 */
function reviewsOf(
  repository: string | undefined,
  configuration: MemoryConfigurationStore,
  decisions: TestDecisionStorePort,
  sessions: ReviewSessions,
  now?: () => Date,
  lessons?: MemoryLessonStore,
  newId?: () => string,
  tests?: Pick<RepositoryTests, "refresh">,
): TestReviews {
  const designs = new DesignedTests({ repository, configuration, catalogs: new MemoryReviewCatalogStore() });
  return new TestReviews({
    repository,
    configuration,
    decisions,
    sessions,
    designs: { list: () => designs.refresh() },
    ...(now === undefined ? {} : { now }),
    ...(lessons === undefined ? {} : { lessons }),
    ...(newId === undefined ? {} : { newId }),
    ...(tests === undefined ? {} : { tests }),
  });
}

describe("the review of the tests the agents wrote", () => {
  it("keep the tests the designs wrote once read, and read the repository again when asked", async () => {
    const root = repository();
    const catalogs = new MemoryReviewCatalogStore();
    const designs = new DesignedTests({ repository: root, configuration: await configured(), catalogs, now: () => new Date("2026-12-04T10:00:00.000Z") });
    assert.deepEqual(
      (await designs.list()).map(({ id }) => id),
      [LIST, OPEN],
    );
    assert.equal(catalogs.readAt, "2026-12-04T10:00:00.000Z");
    rmSync(join(root, ".oqas", "designs"), { recursive: true });
    assert.deepEqual(
      (await designs.list()).map(({ id }) => id),
      [LIST, OPEN],
    );
    assert.deepEqual(await designs.refresh(), []);
    assert.deepEqual(await new DesignedTests({ repository: undefined, configuration: await configured(), catalogs }).refresh(), []);
  });

  it("keep an image a design wrote among the files of its tests, and read no text of it", async () => {
    const root = repository();
    const IMAGE = `${FOLDER}/open-order.spec.ts-snapshots/orders.png`;
    git(root, "switch", "-q", "oqas/design-20261127T090000Z");
    mkdirSync(join(root, dirname(IMAGE)), { recursive: true });
    writeFileSync(join(root, IMAGE), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02, 0x00]));
    git(root, "add", IMAGE);
    git(root, "commit", "-q", "-m", "test: add the reference image of a visual test");
    git(root, "switch", "-q", "main");
    const designs = new DesignedTests({ repository: root, configuration: await configured(), catalogs: new MemoryReviewCatalogStore() });
    const [proposal] = await designs.refresh();
    // The image enters the working branch with the test, and the review reads the files of text alone.
    assert.deepEqual(proposal!.support, ["apps/shop/pages/orders-page.ts", IMAGE]);
    assert.deepEqual(
      proposal!.files.map(({ path }) => path),
      [`${FOLDER}/list-orders.spec.ts`, "apps/shop/pages/orders-page.ts"],
    );
  });

  it("tells, of an update, how many tests follow each file of blocks it changes, as the catalogue of the blocks reads them", async () => {
    const root = repository(true);
    const designs = new DesignedTests({ repository: root, configuration: await configured(), catalogs: new MemoryReviewCatalogStore() });
    const BLOCKS = "apps/shop/blocks/orders.ts";
    // Each proposal changed the file of blocks too.
    const proposals = (await designs.refresh()).map((proposal) => ({ ...proposal, support: [...proposal.support, BLOCKS] }));
    const block = (name: string, tests: string[], journeys: string[]): Block => ({
      application: "shop",
      name,
      title: name,
      signature: "() => Promise<void>",
      inputs: [],
      path: BLOCKS,
      code: "",
      usedBy: { tests, journeys },
    });
    const catalog = {
      items: [block("openOrders", ["a.spec.ts", "b.spec.ts"], ["j.spec.ts"]), block("closeOrders", ["b.spec.ts"], [])],
      anomalies: [],
      journeys: [],
    };
    const reviews = new TestReviews({
      repository: root,
      configuration: await configured(),
      decisions: new MemoryTestDecisionStore(),
      sessions: IDLE,
      designs: { list: async () => proposals },
      blocks: { current: async () => catalog },
    });
    const changed = [{ path: BLOCKS, application: "shop", names: ["openOrders", "closeOrders"], tests: 3 }];
    // A new test creates its blocks: only an update changes some.
    assert.deepEqual(
      (await reviews.queue()).tests.map(({ title, blocks }) => [title, blocks]),
      [
        ["The orders are listed", changed],
        ["An order opens", undefined],
      ],
    );
    assert.deepEqual((await reviews.proposal(LIST)).blocks, changed);
    assert.equal((await reviews.proposal(OPEN)).blocks, undefined);
    // Only an update tells how the tests that use the blocks it changed went when they ran again.
    assert.deepEqual((await reviews.proposal(LIST)).replayed, [{ path: `${FOLDER}/list-orders.spec.ts`, verdict: "failed", failedStep: "1. Open" }]);
    assert.equal((await reviews.proposal(OPEN)).replayed, undefined);
  });

  it("tells the blocks a test proposes, those it uses, and the applications a journey goes through", async () => {
    const reviews = reviewsOf(repository(false, true), await configured(), new MemoryTestDecisionStore(), IDLE);
    const listing = await reviews.proposal(LIST);
    assert.deepEqual([listing.newBlocks, listing.borrowed, listing.applications], [[CART], undefined, undefined]);
    // The queue tells them too, which tells the blocks to review.
    const queued = (await reviews.queue()).tests;
    assert.deepEqual(
      queued.map(({ id, newBlocks }) => [id, newBlocks]),
      [
        [LIST, [CART]],
        [OPEN, undefined],
      ],
    );
    const opening = await reviews.proposal(OPEN);
    assert.deepEqual(
      [opening.reusedBlocks, opening.borrowed, opening.applications],
      [
        ["shop/openCart", "shop/signIn"],
        [{ application: "shop", name: "openCart", path: CART.path, proposal: LIST, title: "The orders are listed", status: "in_review" }],
        ["shop", "desk"],
      ],
    );
  });

  it("criterion 3: refuses to validate a test before the one its blocks were proposed with, naming the block, then accepts it", async () => {
    const root = repository(false, true);
    const reviews = reviewsOf(root, await configured(), new MemoryTestDecisionStore(), IDLE);
    await assert.rejects(reviews.decide(OPEN, { status: "validated" }), (error: unknown) => {
      assert.ok(error instanceof ReviewRefusedError);
      assert.match(
        error.message,
        /uses blocks not validated yet: shop\/openCart, proposed with "The orders are listed"\. Validate the test each was proposed with first, or set it aside\.$/,
      );
      return true;
    });
    await reviews.decide(LIST, { status: "validated" });
    assert.equal((await reviews.decide(OPEN, { status: "validated" })).decision.status, "validated");
  });

  it("criterion 5: sets aside with a test the tests that use a block proposed with it, with its reason and why", async () => {
    const reviews = reviewsOf(repository(false, true), await configured(), new MemoryTestDecisionStore(), IDLE, () => new Date("2026-12-05T10:00:00.000Z"));
    await reviews.decide(LIST, { status: "set_aside", reason: "out_of_scope" });
    const queue = await reviews.queue();
    assert.deepEqual(queue.counts, { inReview: 0, setAside: 2, updates: 0 });
    assert.deepEqual((await reviews.proposal(OPEN)).decision, {
      id: OPEN,
      status: "set_aside",
      at: "2026-12-05T10:00:00.000Z",
      version: 1,
      reason: "out_of_scope",
      note: 'Set aside with "The orders are listed", which proposed the block shop/openCart it uses.',
    });
  });

  it("tells an update apart: a test the repository had when its design started, with its text then, counted apart among those to review", async () => {
    const reviews = reviewsOf(repository(true), await configured(), new MemoryTestDecisionStore(), IDLE);
    const queue = await reviews.queue();
    assert.deepEqual(queue.counts, { inReview: 2, setAside: 0, updates: 1 });
    assert.deepEqual(
      queue.tests.map(({ title, update }) => [title, update]),
      [
        ["The orders are listed", true],
        ["An order opens", undefined],
      ],
    );
    assert.match((await reviews.proposal(LIST)).before!, /\/\/ before/);
    assert.equal((await reviews.proposal(OPEN)).before, undefined);
  });

  it("lists the tests a design kept as passing or failing because of the application, whose file its branch has, with what was decided of each", async () => {
    const decisions = new MemoryTestDecisionStore();
    const reviews = reviewsOf(repository(), await configured(), decisions, IDLE);
    const queue = await reviews.queue();
    assert.deepEqual(queue.counts, { inReview: 2, setAside: 0, updates: 0 });
    assert.deepEqual(
      queue.tests.map(({ id, title, status, verdict, runs, reviewed, remarkCount }) => [id, title, status, verdict, runs, reviewed, remarkCount]),
      [
        [LIST, "The orders are listed", "in_review", "passed", 2, false, 0],
        [OPEN, "An order opens", "in_review", "failed", 2, true, 3],
      ],
    );
    assert.deepEqual(
      [queue.tests[0]!.path, queue.tests[0]!.application, queue.tests[0]!.domain, queue.tests[0]!.feature, queue.tests[0]!.branch, queue.tests[0]!.designedAt],
      [`${FOLDER}/list-orders.spec.ts`, "shop", "orders", "listing", "oqas/design-20261127T090000Z", "2026-11-27T09:00:00.000Z"],
    );
    // A test set aside stays listed with its status; one validated entered the working branch and leaves the queue.
    await decisions.set({ id: LIST, status: "set_aside", at: "2026-11-27T10:00:00.000Z", reason: "covered", coveredBy: `${FOLDER}/other.spec.ts`, version: 1 });
    await decisions.set({ id: OPEN, status: "validated", at: "2026-11-27T10:00:00.000Z", version: 1 });
    const decided = await reviews.queue();
    assert.deepEqual([decided.counts, decided.tests.map(({ id, status }) => [id, status])], [{ inReview: 0, setAside: 1, updates: 0 }, [[LIST, "set_aside"]]]);
  });

  it("tells what a person reads to decide of a test: its brief, its intent, its steps, the remarks of its reviewers and the files its design wrote", async () => {
    const reviews = reviewsOf(repository(), await configured(), new MemoryTestDecisionStore(), IDLE);
    const proposal = (await reviews.proposal(OPEN))!;
    assert.deepEqual(
      [proposal.brief, proposal.intent, proposal.sources, proposal.steps, proposal.reason, proposal.decision],
      [
        "The orders.",
        "Verify that an order opens.",
        [{ source: "order-specs", item: "Orders" }, { source: "shop" }],
        [{ action: "Open the orders", expects: ["The orders show"] }],
        "Classed failing-application.",
        undefined,
      ],
    );
    assert.deepEqual(proposal.remarks, [
      { about: "coherence", where: "step 1", what: "It does not check the total." },
      { about: "code", where: "line 3", what: "Use a role.", rule: "PW-LOC-01" },
      { about: "code", where: "step 2", what: "Name the step after what it does." },
    ]);
    // Its own file first, then what its design wrote besides the tests; nothing of the state folder.
    assert.deepEqual(
      proposal.files.map(({ path, added }) => [path, added]),
      [
        [`${FOLDER}/open-order.spec.ts`, 1],
        ["apps/shop/pages/orders-page.ts", 2],
      ],
    );
    assert.match(proposal.files[0]!.content, new RegExp(`@oqas-id-${OPEN}`));
    await assert.rejects(reviews.proposal("44444444-4444-4444-8444-444444444444"), UnknownProposalError);
  });

  it("gives the decision made of a test, and lists none without a repository, a configuration in force or a design", async () => {
    const decisions = new MemoryTestDecisionStore();
    const root = repository();
    const reviews = reviewsOf(root, await configured(), decisions, IDLE);
    await decisions.set({ id: LIST, status: "set_aside", at: "2026-11-27T10:00:00.000Z", reason: "out_of_scope", version: 1 });
    const proposal = await reviews.proposal(LIST);
    assert.deepEqual(
      [proposal.decision, proposal.version],
      [{ id: LIST, status: "set_aside", at: "2026-11-27T10:00:00.000Z", reason: "out_of_scope", version: 1 }, 1],
    );
    assert.deepEqual((await reviewsOf(undefined, await configured(), decisions, IDLE).queue()).tests, []);
    assert.deepEqual((await reviewsOf(root, new MemoryConfigurationStore(), decisions, IDLE).queue()).tests, []);
    assert.deepEqual((await reviewsOf(mkdtempSync(join(tmpdir(), "oqas-reviews-")), await configured(), decisions, IDLE).queue()).tests, []);
  });

  it("keeps the latest design of a test, leaves out what cannot be read, and follows the folders the configuration names", async () => {
    const root = mkdtempSync(join(tmpdir(), "oqas-reviews-"));
    git(root, "init", "-q", "-b", "main");
    git(root, "config", "user.email", "maintainer@example.com");
    git(root, "config", "user.name", "Maintainer");
    written(root, "package.json", "{}\n");
    written(root, "apps/shop/pages/old-page.ts", "export class OldPage {}\n");
    written(root, `${FOLDER}/kept.spec.ts`, `test("Kept", { tag: ["@oqas-id-${KEPT}"] }, async () => {});\n`);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "chore: start");
    const base = git(root, "rev-parse", "HEAD").trim();
    /** A branch from the start that writes the files given, its own name the design's. */
    const branch = (name: string, files: Readonly<Record<string, string>>): void => {
      git(root, "switch", "-q", "-c", name, base);
      for (const [path, text] of Object.entries(files)) written(root, path, text);
      // The design removed a page object the tests no longer need.
      git(root, "rm", "-q", "apps/shop/pages/old-page.ts");
      git(root, "add", "-A");
      git(root, "commit", "-q", "-m", `test: ${name}`);
      git(root, "switch", "-q", "main");
    };
    const tagged = `test("List the orders", { tag: ["@oqas-id-${LIST}"] }, async () => {});\n`;
    branch("oqas/design-a", { [`${FOLDER}/list-orders.spec.ts`]: tagged });
    // The later design writes the test again, with what the harness keeps of the knowledge and of the state beside it.
    branch("oqas/design-b", {
      [`${FOLDER}/list-orders.spec.ts`]: `${tagged}// again\n`,
      "kb/cards/shop.json": "{}\n",
      "state/notes.md": "x\n",
      [`${FOLDER}/untagged.spec.ts`]: 'test("Untagged", async () => {});\n',
    });
    const plan = (name: string) => {
      const path = `state/designs/${name}.plan.md`;
      written(
        root,
        path,
        planFileText({
          formatVersion: 2,
          design: name,
          environment: "local",
          scenarios: [scenario("list-orders", "The orders are listed"), scenario("untagged", "Untagged"), scenario("kept", "Kept")],
        }),
      );
      return path;
    };
    const state = (name: string, at: string, fields: object) =>
      written(root, `state/designs/${name}.json`, JSON.stringify({ formatVersion: 4, producedAt: at, environment: "local", base, ...fields }));
    state("design-a", "2026-11-27T08:00:00.000Z", { plan: plan("design-a"), branch: "oqas/design-a", tests: [designed("list-orders", "passed")] });
    state("design-b", "2026-11-27T09:00:00.000Z", {
      plan: plan("design-b"),
      branch: "oqas/design-b",
      tests: [designed("list-orders", "passed"), designed("untagged", "passed")],
    });
    // A design whose branch is gone, one whose plan cannot be read, one of a scenario its plan does not hold, and one that kept no test.
    state("design-c", "2026-11-27T10:00:00.000Z", { plan: plan("design-c"), branch: "oqas/gone", tests: [designed("list-orders", "passed")] });
    state("design-d", "2026-11-27T11:00:00.000Z", { plan: "state/designs/none.plan.md", branch: "oqas/design-b", tests: [designed("list-orders", "passed")] });
    state("design-e", "2026-11-27T12:00:00.000Z", { plan: plan("design-e"), branch: "oqas/design-b", tests: [designed("elsewhere", "passed")] });
    state("design-f", "2026-11-27T13:00:00.000Z", { plan: plan("design-f"), branch: "oqas/design-b" });
    // A design that kept a test as the start had it, from a revision the repository no longer knows.
    written(
      root,
      "state/designs/design-g.json",
      JSON.stringify({
        formatVersion: 4,
        producedAt: "2026-11-27T14:00:00.000Z",
        environment: "local",
        base: "0123456789abcdef0123456789abcdef01234567",
        plan: plan("design-g"),
        branch: "main",
        tests: [designed("kept", "passed")],
      }),
    );
    const configuration = new MemoryConfigurationStore();
    await configuration.record(
      { origin: "file", fileDigest: "a1", document: { ...DOCUMENT, repository: { stateDir: "state/", knowledgeDir: "kb" } } as OqasConfig },
      0,
    );
    const reviews = reviewsOf(root, configuration, new MemoryTestDecisionStore(), IDLE);
    const queue = await reviews.queue();
    assert.deepEqual(
      queue.tests.map(({ id, branch, designedAt }) => [id, branch, designedAt]),
      [
        [LIST, "oqas/design-b", "2026-11-27T09:00:00.000Z"],
        [KEPT, "main", "2026-11-27T14:00:00.000Z"],
      ],
    );
    // Nothing of the folders of the harness is a file of the test.
    assert.deepEqual(
      (await reviews.proposal(LIST)).files.map(({ path }) => path),
      [`${FOLDER}/list-orders.spec.ts`],
    );
    assert.deepEqual(
      (await reviews.proposal(KEPT)).files.map(({ path, added }) => [path, added]),
      [[`${FOLDER}/kept.spec.ts`, 0]],
    );
    // The page object the design removed is removed from the working branch with the test.
    await reviews.decide(LIST, { status: "validated" });
    assert.deepEqual(
      git(root, "show", "--name-status", "--format=", "HEAD").trim().split("\n").toSorted(),
      ["D\tapps/shop/pages/old-page.ts", `A\t${FOLDER}/list-orders.spec.ts`].toSorted(),
    );
  });
});

describe("the decisions of the review", () => {
  const AT = new Date("2026-11-27T10:00:00.000Z");

  it("set a test aside with why, keep it listed, and refuse to decide of it again or of a test no design gave", async () => {
    const decisions = new MemoryTestDecisionStore();
    const reviews = reviewsOf(repository(), await configured(), decisions, IDLE, () => AT);
    const decided = await reviews.decide(LIST, { status: "set_aside", reason: "covered", coveredBy: `${FOLDER}/other.spec.ts`, note: "Same steps." });
    const kept = {
      id: LIST,
      at: AT.toISOString(),
      version: 1,
      status: "set_aside",
      reason: "covered",
      coveredBy: `${FOLDER}/other.spec.ts`,
      note: "Same steps.",
    };
    assert.deepEqual(decided, { decision: kept });
    assert.deepEqual(await decisions.list(), [kept]);
    await assert.rejects(reviews.decide(LIST, { status: "validated" }), new ReviewRefusedError(`The test ${FOLDER}/list-orders.spec.ts is set aside already.`));
    await assert.rejects(reviews.decide("44444444-4444-4444-8444-444444444444", { status: "validated" }), UnknownProposalError);
  });

  it("keep a test set aside as a lesson of refusal when asked, for the design of the tests of its application, and none otherwise", async () => {
    const lessons = new MemoryLessonStore();
    const reviews = reviewsOf(
      repository(),
      await configured(),
      new MemoryTestDecisionStore(),
      IDLE,
      () => AT,
      lessons,
      () => "l1",
    );
    const decided = await reviews.decide(LIST, {
      status: "set_aside",
      reason: "covered",
      coveredBy: `${FOLDER}/other.spec.ts`,
      note: "Same steps.",
      remember: true,
    });
    // What is remembered is no part of the decision kept.
    assert.equal("remember" in decided.decision, false);
    await reviews.decide(OPEN, { status: "set_aside", reason: "wrong_level" });
    assert.deepEqual(await lessons.list(), [
      {
        id: "l1",
        kind: "refusal",
        text: `Do not propose again the scenario "The orders are listed": another test already verifies it (${FOLDER}/other.spec.ts). Same steps.`,
        application: "shop",
        target: "design",
        active: true,
        at: AT.toISOString(),
        test: LIST,
      },
    ]);
  });

  it("keep a lesson of refusal within the longest a lesson may be, for a long note", async () => {
    const lessons = new MemoryLessonStore();
    const reviews = reviewsOf(
      repository(),
      await configured(),
      new MemoryTestDecisionStore(),
      IDLE,
      () => AT,
      lessons,
      () => "l1",
    );
    await reviews.decide(LIST, { status: "set_aside", reason: "wrong_oracle", note: "x".repeat(MAX_SET_ASIDE_NOTE), remember: true });
    const [lesson] = await lessons.list();
    assert.equal(lesson!.text.length, MAX_LESSON);
    assert.match(lesson!.text, /^Do not propose again the scenario "The orders are listed": what it expects is not what the application should do\. x+…$/);
    await reviews.decide(OPEN, { status: "set_aside", reason: "out_of_scope", remember: true });
    assert.match((await lessons.list()).find(({ test }) => test === OPEN)!.text, /: it is out of the scope of the tests\.$/);
  });

  it("put a test set aside back in review as it was, and refuse to for a test in review, validated, or no design gave", async () => {
    const decisions = new MemoryTestDecisionStore();
    const reviews = reviewsOf(repository(), await configured(), decisions, IDLE, () => AT);
    await reviews.decide(LIST, { status: "set_aside", reason: "wrong_level" });
    await decisions.set({ id: OPEN, status: "validated", at: AT.toISOString(), version: 1 });
    await reviews.restore(LIST);
    assert.deepEqual(await decisions.list(), [{ id: OPEN, status: "validated", at: AT.toISOString(), version: 1 }]);
    assert.equal((await reviews.proposal(LIST)).status, "in_review");
    await assert.rejects(reviews.restore(LIST), new ReviewRefusedError(`The test ${FOLDER}/list-orders.spec.ts is in review already.`));
    await assert.rejects(
      reviews.restore(OPEN),
      new ReviewRefusedError(`The test ${FOLDER}/open-order.spec.ts is validated already: it is in the working branch.`),
    );
    await assert.rejects(reviews.restore("44444444-4444-4444-8444-444444444444"), UnknownProposalError);
  });

  it("validates a test: its file and those its design wrote enter the working branch, committed there, nothing pushed, and the tests are read again", async () => {
    const root = repository();
    const decisions = new MemoryTestDecisionStore();
    let readings = 0;
    const tests = {
      refresh: () => {
        readings += 1;
        return Promise.resolve({ items: [], anomalies: [], sources: [] });
      },
    };
    const reviews = reviewsOf(root, await configured(), decisions, IDLE, () => AT, undefined, undefined, tests);
    assert.deepEqual(await reviews.decide(OPEN, { status: "validated" }), {
      decision: { id: OPEN, status: "validated", at: AT.toISOString(), version: 1 },
      entered: { branch: "main", committed: true },
    });
    assert.equal(readings, 1);
    assert.equal(git(root, "branch", "--show-current").trim(), "main");
    assert.equal(git(root, "log", "-1", "--format=%s").trim(), "test: keep An order opens");
    assert.deepEqual(git(root, "show", "--name-only", "--format=", "HEAD").trim().split("\n").toSorted(), [
      "apps/shop/pages/orders-page.ts",
      `${FOLDER}/open-order.spec.ts`,
    ]);
    // The test validated leaves the queue; validated again, it is refused.
    assert.deepEqual(
      (await reviews.queue()).tests.map(({ id }) => id),
      [LIST],
    );
    await assert.rejects(reviews.decide(OPEN, { status: "validated" }), /is validated already: it is in the working branch\.$/);
    // A test whose files the branch has already as its design wrote them enters it without a commit.
    git(root, "checkout", "oqas/design-20261127T090000Z", "--", `${FOLDER}/list-orders.spec.ts`);
    git(root, "commit", "-q", "-m", "test: take the listing by hand");
    assert.deepEqual((await reviews.decide(LIST, { status: "validated" })).entered, { branch: "main", committed: false });
  });

  it("takes the test into the branch the person works on when the checkout is on the branch of a design", async () => {
    const root = repository();
    git(root, "branch", "feature");
    git(root, "switch", "-q", "oqas/design-20261127T090000Z");
    const reviews = reviewsOf(root, await configured(), new MemoryTestDecisionStore(), IDLE, () => AT);
    // Of several branches that hold where the design started, main is the one.
    assert.deepEqual((await reviews.decide(LIST, { status: "validated" })).entered, { branch: "main", committed: true });
    assert.equal(git(root, "branch", "--show-current").trim(), "main");
  });

  it("refuses to validate while a session runs or waits, while a tracked file is changed, and when no branch of the person stands out", async () => {
    const root = repository();
    const busy = { sessions: () => Promise.resolve([{ state: "queued" }] as never) };
    await assert.rejects(
      reviewsOf(root, await configured(), new MemoryTestDecisionStore(), busy).decide(LIST, { status: "validated" }),
      new ReviewRefusedError("A session runs or waits in the test repository: validate the test once it ended."),
    );
    const reviews = reviewsOf(root, await configured(), new MemoryTestDecisionStore(), IDLE);
    // What the harness writes itself does not stop it; a file of the person does.
    written(root, "oqas.json", "{}\n");
    written(root, "package.json", '{ "changed": true }\n');
    await assert.rejects(
      reviews.decide(LIST, { status: "validated" }),
      /^ReviewRefusedError: Tracked files are changed: package\.json\. Commit them or put them aside, then validate again\.$/,
    );
    git(root, "checkout", "--", "package.json");
    // On the branch of the design, with two branches of the person and no main, none is chosen for them.
    git(root, "branch", "-m", "main", "trunk");
    git(root, "branch", "feature");
    git(root, "switch", "-q", "oqas/design-20261127T090000Z");
    await assert.rejects(
      reviews.decide(LIST, { status: "validated" }),
      /Several branches of yours hold the revision the design started from \(feature, trunk\)/,
    );
    git(root, "branch", "-D", "feature", "trunk");
    await assert.rejects(reviews.decide(LIST, { status: "validated" }), /No branch of yours holds the revision the design started from/);
  });

  it("takes the test into the only branch of the person, from the branch of a design or a detached checkout, and says what git refused", async () => {
    const root = repository();
    git(root, "branch", "-m", "main", "trunk");
    git(root, "switch", "-q", "oqas/design-20261127T090000Z");
    const reviews = reviewsOf(root, await configured(), new MemoryTestDecisionStore(), IDLE, () => AT);
    assert.deepEqual((await reviews.decide(LIST, { status: "validated" })).entered, { branch: "trunk", committed: true });
    git(root, "switch", "-q", "--detach", "HEAD");
    // git commits with the hooks of the repository: one that refuses the commit refuses the validation, with what git said.
    written(root, ".git/hooks/pre-commit", "#!/bin/sh\necho 'The commit is refused by the team.' >&2\nexit 1\n");
    chmodSync(join(root, ".git/hooks/pre-commit"), 0o755);
    await assert.rejects(reviews.decide(OPEN, { status: "validated" }), /^ReviewRefusedError: git commit failed: The commit is refused by the team\.$/);
  });
});

describe("a decision made from a version another decision replaced", () => {
  const AT = new Date("2026-11-27T10:00:00.000Z");
  const PATH = `${FOLDER}/list-orders.spec.ts`;

  it("is refused, with where the test stands and its version, and nothing is applied: the first of two decisions from one version is kept", async () => {
    const decisions = new MemoryTestDecisionStore();
    const reviews = reviewsOf(repository(), await configured(), decisions, IDLE, () => AT);
    assert.equal((await reviews.queue()).tests.find(({ id }) => id === LIST)!.version, 0);
    await reviews.decide(LIST, { status: "set_aside", reason: "wrong_level" }, 0);
    const stale = new StaleVersionError(`The test ${PATH} is set aside`, 0, 1);
    await assert.rejects(reviews.decide(LIST, { status: "validated" }, 0), stale);
    await assert.rejects(reviews.correct(LIST, { instruction: "Use Max." }, 0), stale);
    await assert.rejects(reviews.restore(LIST, 0), stale);
    assert.equal((await reviews.proposal(LIST)).version, 1);
    // Put back in review from the version read, the test stands as nothing was decided of it.
    await reviews.restore(LIST, 1);
    assert.deepEqual([(await reviews.proposal(LIST)).status, (await reviews.proposal(LIST)).version], ["in_review", 0]);
  });

  it("is refused too when another decision was kept between the read and the write", async () => {
    const decisions = new MemoryTestDecisionStore();
    const racing = { list: () => decisions.list(), set: () => Promise.resolve(false), drop: () => Promise.resolve(false) };
    const reviews = reviewsOf(repository(), await configured(), racing, IDLE, () => AT);
    await assert.rejects(reviews.decide(LIST, { status: "set_aside", reason: "wrong_level" }), new StaleVersionError(`The test ${PATH} is in review`, 0, 0));
    await decisions.set({ id: LIST, status: "set_aside", at: AT.toISOString(), reason: "wrong_level", version: 1 });
    await assert.rejects(reviews.restore(LIST), new StaleVersionError(`The test ${PATH} is set aside`, 1, 1));
  });
});

describe("the correction of a test to review", () => {
  const AT = new Date("2026-11-27T10:00:00.000Z");
  const BRANCH = "oqas/design-20261127T090000Z";

  /** The sessions of an instance, the one that wrote the design among them, which a correction resumes. */
  function writers(
    state: Session["state"] = "completed",
    branch = BRANCH,
    openedAt = "2026-11-27T09:00:00.000Z",
  ): ReviewSessions & { resumed: [string, string][]; list: Session[] } {
    const result = { outcome: "passed" as const, durationMs: 1, modelRequests: 1, branch, tests: [] };
    const fake = {
      resumed: [] as [string, string][],
      list: [{ id: "s1", openedAt, lastEventAt: "2026-11-27T09:30:00.000Z", state, result }] as Session[],
      sessions: () => Promise.resolve(fake.list),
      resume: (id: string, { text }: { text: string }) => {
        fake.resumed.push([id, text]);
        fake.list = fake.list.map((session) => (session.id === id ? { ...session, state: "running" } : session));
        return Promise.resolve(fake.list[0]!);
      },
    };
    return fake;
  }

  it("resumes the session that wrote the test with what the person asks, and keeps it in correction while that session goes on", async () => {
    const decisions = new MemoryTestDecisionStore();
    const sessions = writers();
    const reviews = reviewsOf(repository(), await configured(), decisions, sessions, () => AT);
    const corrected = await reviews.correct(LIST, { instruction: "Use the order of Max." });
    const decision = { id: LIST, status: "in_correction", at: AT.toISOString(), instruction: "Use the order of Max.", session: "s1", version: 1 };
    assert.deepEqual([corrected.decision, corrected.session.state], [decision, "running"]);
    assert.deepEqual(sessions.resumed, [
      [
        "s1",
        `Fix the test ${FOLDER}/list-orders.spec.ts, "The orders are listed", which a person reviewed and asks to correct. Repair it in its own file, keeping to its scenario, and run it again. What the person asks:\nUse the order of Max.`,
      ],
    ]);
    const queue = await reviews.queue();
    assert.deepEqual([queue.tests.find(({ id }) => id === LIST)?.status, queue.counts.inReview], ["in_correction", 2]);
    await assert.rejects(
      reviews.decide(LIST, { status: "validated" }),
      new ReviewRefusedError(`The test ${FOLDER}/list-orders.spec.ts is being corrected: decide of it once the session that corrects it ended.`),
    );
    // Once the session ended, the test is to review again, with what was asked.
    sessions.list = sessions.list.map((session) => ({ ...session, state: "completed" }));
    const proposal = await reviews.proposal(LIST);
    assert.deepEqual([proposal.status, proposal.decision], ["in_review", decision]);
    // Kept as a lesson when asked, the instruction is given to the agents that design the tests of the application.
    const lessons = new MemoryLessonStore();
    const remembering = reviewsOf(
      repository(),
      await configured(),
      decisions,
      sessions,
      () => AT,
      lessons,
      () => "l1",
    );
    await remembering.correct(LIST, { instruction: "Again.", remember: true });
    assert.equal(sessions.resumed.length, 2);
    assert.deepEqual(await lessons.list(), [
      { id: "l1", kind: "correction", text: "Again.", application: "shop", target: "design", active: true, at: AT.toISOString(), test: LIST },
    ]);
  });

  it("is refused for a test not in review, one no session of the instance wrote, one whose session goes on, or one no design gave, and resumes the session that ran when the design was produced", async () => {
    const decisions = new MemoryTestDecisionStore();
    const reviews = (sessions: ReviewSessions) => configured().then((configuration) => reviewsOf(repository(), configuration, decisions, sessions, () => AT));
    await decisions.set({ id: LIST, status: "set_aside", at: AT.toISOString(), reason: "wrong_level", version: 1 });
    await assert.rejects(
      (await reviews(writers())).correct(LIST, { instruction: "x" }),
      new ReviewRefusedError(`The test ${FOLDER}/list-orders.spec.ts is set aside already.`),
    );
    await assert.rejects(
      (await reviews(writers("completed", "oqas/elsewhere", "2026-11-27T09:10:00.000Z"))).correct(OPEN, { instruction: "x" }),
      new ReviewRefusedError(`No session of this instance wrote the test ${FOLDER}/open-order.spec.ts: open one that asks to fix it, in your words.`),
    );
    await assert.rejects(
      (await reviews(writers("running"))).correct(OPEN, { instruction: "x" }),
      new ReviewRefusedError(`The session s1 that wrote the test ${FOLDER}/open-order.spec.ts still goes on: ask for the correction once it ended.`),
    );
    await assert.rejects((await reviews(writers())).correct("44444444-4444-4444-8444-444444444444", { instruction: "x" }), UnknownProposalError);
    // A session that went on to write another design is still the one that wrote this one, which it produced while it ran.
    const later = writers("completed", "oqas/elsewhere");
    await (await reviews(later)).correct(OPEN, { instruction: "x" });
    assert.deepEqual(
      later.resumed.map(([id]) => id),
      ["s1"],
    );
  });
});
