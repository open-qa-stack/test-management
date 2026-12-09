import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { countedTests, DESIGNS_FOLDER, readPlanFile, type DesignedTest, type DesignState } from "@open-qa-stack/agents";
import {
  DEFAULT_REPOSITORY,
  type ConfigurationQueries,
  type DesignedProposal,
  type PlannedScenario,
  type ProposedFile,
  type ReviewCatalogStorePort,
  type ReviewRemark,
} from "@open-qa-stack/domain";
import { harnessFolders } from "./harness-folders.ts";

/** The most git may write out for one file of a test. */
const GIT_OUTPUT_LIMIT = 16 * 1024 * 1024;
/** What git writes in place of the lines added to a file it reads no line of. */
const NO_LINES = "-";

/** The identifier a test bears, in its tag. */
const TEST_ID = /@oqas-id-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/;

/** What the tests the designs wrote are read with. */
export interface DesignedTestsOptions {
  /** Absolute path of the test repository; `undefined` for a host that has none, whose designs wrote none. */
  readonly repository: string | undefined;
  /** What tells the revision in force of the configuration, which names the state folder. */
  readonly configuration: ConfigurationQueries;
  /** Where the tests are kept, as they were last read. */
  readonly catalogs: ReviewCatalogStorePort;
  /** The clock that dates a reading. */
  readonly now?: () => Date;
}

/**
 * The tests the designs wrote for a person to review, as the database of the instance keeps them: each with its
 * scenario, its runs, the remarks of the agents that reviewed it, and the files its design wrote for it.
 *
 * @remarks
 * A test to review is one a design kept as passing, or failing because of the application, on its branch: its state,
 * in the state folder of the test repository, names it, its plan gives its scenario, and the branch has its file, whose
 * tag gives its identifier. A test a later design wrote again is the one of that design. They are read from the
 * repository once, then kept: they are read again when the host starts, when a session ends — it may have written or
 * corrected a design —, and when a person asks for the test repository to be read again.
 */
export class DesignedTests {
  readonly #options: DesignedTestsOptions;

  /** @param options - The test repository, its configuration, and where the tests are kept. */
  constructor(options: DesignedTestsOptions) {
    this.#options = options;
  }

  /** @returns The tests kept, the latest design of each identifier, in the order of the designs; read from the repository when none are kept yet. */
  async list(): Promise<readonly DesignedProposal[]> {
    return (await this.#options.catalogs.current()) ?? this.refresh();
  }

  /**
   * Reads the tests the designs wrote from the test repository as it is now, and keeps them in place of those before.
   *
   * @returns The tests read; none without a repository or a revision in force.
   */
  async refresh(): Promise<readonly DesignedProposal[]> {
    const { configuration, catalogs, now = () => new Date() } = this.#options;
    const proposals = await this.#read(await harnessFolders(configuration));
    await catalogs.keep(proposals, now().toISOString());
    return proposals;
  }

  /** The tests the designs kept and whose file their branch has, the latest design of each identifier, in the order of the designs. */
  async #read(reserved: readonly string[]): Promise<DesignedProposal[]> {
    const { repository, configuration } = this.#options;
    const revision = await configuration.inForce();
    if (repository === undefined || revision === undefined) return [];
    const folder = join(repository, revision.document.repository?.stateDir ?? DEFAULT_REPOSITORY.stateDir, DESIGNS_FOLDER);
    const names = (await readdir(folder).catch(() => [])).filter((name) => name.endsWith(".json")).toSorted((a, b) => a.localeCompare(b));
    const found = new Map<string, DesignedProposal>();
    for (const name of names) {
      const state = JSON.parse(await readFile(join(folder, name), "utf8")) as DesignState;
      const plan = readPlanFile(await readFile(join(repository, state.plan), "utf8").catch(() => ""));
      const { added: changed, binary } = await this.#changed(state);
      const support = supportOf([...changed.keys(), ...binary], reserved);
      for (const test of countedTests(state.tests ?? [])) {
        const scenario = plan?.scenarios.find((candidate) => candidate.id === test.scenario);
        const content = await this.#git("show", `${state.branch}:${test.path}`);
        const id = content === undefined ? undefined : TEST_ID.exec(content)?.[1];
        if (scenario === undefined || id === undefined) continue;
        // A test whose file the revision the design started from had is one it rewrote: an update.
        const before = await this.#git("show", `${state.base}:${test.path}`);
        // A file with no text, such as the reference image of a visual test, is of the test and has nothing to read.
        const files = await this.#files(
          state.branch,
          [test.path, ...support].filter((path) => !binary.has(path)),
          changed,
        );
        found.delete(id);
        found.set(id, proposalOf({ id, state, test, scenario, files, support, before }));
      }
    }
    return [...found.values()];
  }

  /** The files of a branch that it still has, each with how many lines its design added to it. */
  async #files(branch: string, paths: readonly string[], added: ReadonlyMap<string, number>): Promise<ProposedFile[]> {
    const files: ProposedFile[] = [];
    for (const path of paths) {
      const content = await this.#git("show", `${branch}:${path}`);
      if (content !== undefined) files.push({ path, content, added: added.get(path) ?? 0 });
    }
    return files;
  }

  /**
   * The files a design changed on its branch, from the revision it started from: those of text by how many lines it
   * added to each, and those git counts no line of, such as an image.
   */
  async #changed(state: DesignState): Promise<{ readonly added: Map<string, number>; readonly binary: Set<string> }> {
    const counts = (await this.#git("diff", "--numstat", state.base, state.branch)) ?? "";
    const lines = counts
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => line.split("\t"));
    return {
      added: new Map(lines.filter(([plus]) => plus !== NO_LINES).map(([plus, , file]) => [file!, Number(plus)] as const)),
      binary: new Set(lines.filter(([plus]) => plus === NO_LINES).map(([, , file]) => file!)),
    };
  }

  /** What git writes out in the test repository; `undefined` when it fails. */
  #git(...args: string[]): Promise<string | undefined> {
    return new Promise((resolve) =>
      execFile("git", args, { cwd: this.#options.repository, maxBuffer: GIT_OUTPUT_LIMIT }, (error, stdout) => resolve(error === null ? stdout : undefined)),
    );
  }
}

/** The files a design changed besides its tests and what the harness keeps: those a test relies on, such as page objects. */
function supportOf(changed: readonly string[], reserved: readonly string[]): string[] {
  return changed.filter((file) => !file.endsWith(".spec.ts") && !reserved.some((folder) => file.startsWith(folder)));
}

/** A test of a design, with what its state, its plan and its branch tell of it. */
interface Read {
  readonly id: string;
  readonly state: DesignState;
  readonly test: DesignedTest;
  readonly scenario: PlannedScenario;
  readonly files: readonly ProposedFile[];
  readonly support: readonly string[];
  /** The text of its file when its design started, for a test the design rewrote. */
  readonly before: string | undefined;
}

/** A test of a design, as the review keeps it. */
function proposalOf({ id, state, test, scenario, files, support, before }: Read): DesignedProposal {
  const remarks = remarksOf(test);
  return {
    id,
    path: test.path,
    title: scenario.title,
    application: scenario.application,
    domain: scenario.domain,
    feature: scenario.feature,
    level: scenario.level,
    kind: scenario.kind,
    branch: state.branch,
    designedAt: state.producedAt,
    verdict: test.verdict,
    runs: test.runs.length,
    reviewed: test.review !== undefined,
    remarkCount: remarks.length,
    ...(before === undefined ? {} : { update: true as const }),
    ...(state.brief === undefined ? {} : { brief: state.brief }),
    intent: scenario.intent,
    sources: scenario.sources.map(({ source, item }) => (item === undefined ? { source } : { source, item })),
    steps: scenario.steps.map(({ action, expects }) => ({ action, expects: expects.map(({ result }) => result) })),
    reason: test.classes.at(-1)!.reason,
    remarks,
    files,
    ...(before === undefined ? {} : { before }),
    // The tests that use the blocks a repair changed ran again once its design was over.
    ...(before === undefined || state.blockReplay === undefined ? {} : { replayed: state.blockReplay.tests }),
    ...(scenario.applications === undefined ? {} : { applications: scenario.applications }),
    ...(test.createdBlocks === undefined ? {} : { newBlocks: test.createdBlocks }),
    ...(test.blocks === undefined ? {} : { reusedBlocks: test.blocks }),
    base: state.base,
    support,
  };
}

/** The remarks of the agents that reviewed a test: on its coherence first, then on its code. */
function remarksOf({ review, quality }: DesignedTest): ReviewRemark[] {
  const coherence = review === undefined ? [] : review.findings.map(({ where, what }): ReviewRemark => ({ about: "coherence", where, what }));
  const code =
    quality === undefined
      ? []
      : quality.findings.map(({ where, what, rule }): ReviewRemark => ({ about: "code", where, what, ...(rule === undefined ? {} : { rule }) }));
  return [...coherence, ...code];
}
