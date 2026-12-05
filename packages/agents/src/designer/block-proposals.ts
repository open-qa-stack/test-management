import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import { blockCatalog, importedBlocks, type Block, type BlockAnomaly } from "@open-qa-stack/domain";
import { blockSources, moduleSyntax, withBlockIds, type BlockLayout, type BlockSources } from "@open-qa-stack/tools";
import type { CreatedBlock } from "./design-state.ts";
import type { Refusal } from "./refusal.ts";
import { relativeModule } from "./test-fixtures.ts";

/** A file of blocks the agent that writes gives with a test, for a business action no block of the repository does. */
export interface ProposedBlock {
  /** The application whose blocks folder it goes to. */
  readonly application: string;
  /** Its name, such as `quote.ts`. */
  readonly file: string;
  /** Its whole text. */
  readonly content: string;
  /** Why it is created: what no block of the repository does. */
  readonly reason: string;
}

/** Where the files of blocks are written, and put back as they were. */
export interface BlockFiles {
  write(path: string, content: string): Promise<void>;
  restore(path: string): Promise<void>;
}

/** What the gates check in the text of a file of blocks, as in that of a test: secrets, addresses, variables, imports. */
export type BlockTextCheck = (path: string, content: string) => Promise<string[]>;

/**
 * The blocks a test imports.
 *
 * @param testPath - Its path, relative to the root of the repository.
 * @param test - Its text.
 * @param blocks - The blocks it may import.
 * @returns Those it imports; none when its text does not parse.
 */
export async function blocksImported(testPath: string, test: string, blocks: readonly Block[]): Promise<Block[]> {
  const syntax = await moduleSyntax(test);
  const specifiers = syntax.ok ? syntax.imports.flatMap((imported) => imported.module ?? []) : [];
  return importedBlocks(testPath, specifiers, blocks);
}

/** The name of a file of blocks: a slug, then `.ts`. */
const BLOCK_FILE = /^[a-z0-9][a-z0-9-]*\.ts$/;

/** The files and the blocks a run of a test was given, kept until its scenario is closed. */
interface ProposedRun {
  readonly files: ReadonlyMap<string, string>;
  readonly blocks: readonly Block[];
  /** The blocks of the files of the repository the run changed, which take the place of theirs. */
  readonly changed: readonly Block[];
  readonly reasons: ReadonlyMap<string, string>;
}

/**
 * The blocks a design creates: the files of blocks the agent that writes gives with the runs of a test, written in the blocks
 * folder of their application for the time of the scenario, and kept with its test once it is closed.
 *
 * @remarks
 * A file is checked before its test runs: in the blocks folder of an application the scenario acts on, under a name of its
 * own, each function it exports a block — its body returns its step, `test.step`, with a written title —, none of the name of
 * a block of its application nor of the title of a block of the repository, and imported by the test. The blocks of a
 * scenario closed with a test are those of the run of the text kept; the others are put back as they were. Those kept join
 * the catalogue the next scenarios are told of. Each block created is given its identifier, the tag `@oqas-id <uuid>` of
 * its documentation comment, before its file is written.
 *
 * A test that repairs one the repository has may also change a file of blocks that test imports: what fails may be in a
 * block, which every test that uses it then follows. Its blocks take the place of those of the file in the catalogue; a
 * block of it without an identifier is given one, as a block created is.
 */
export class BlockProposals {
  readonly #root: string;
  readonly #layout: BlockLayout;
  readonly #files: BlockFiles;
  readonly #check: BlockTextCheck;
  readonly #base: readonly Block[];
  readonly #newId: () => string;
  /** The blocks the scenarios closed kept, with why each was created. */
  readonly #kept: (Block & { readonly reason: string })[] = [];
  /** The blocks of the files of the repository the scenarios closed changed, by the path of their file. */
  readonly #changed = new Map<string, readonly Block[]>();
  /** The files the scenario open has written, by their paths. */
  readonly #open = new Set<string>();
  /** The files and blocks of each run of the scenario open, by the text of its test. */
  readonly #runs = new Map<string, ProposedRun>();
  /** What a scenario closed leaves to write and to put back before the next run. */
  #pending: { readonly write: ReadonlyMap<string, string>; readonly restore: readonly string[] } = { write: new Map(), restore: [] };

  /**
   * @param root - Absolute path of the test repository.
   * @param layout - Where it holds its applications, their blocks and its journeys.
   * @param files - Where the files are written.
   * @param check - What the gates check in the text of each file.
   * @param base - The blocks of the repository at the start of the design.
   * @param newId - Gives the identifier of each block created; a random UUID by default.
   */
  public constructor(root: string, layout: BlockLayout, files: BlockFiles, check: BlockTextCheck, base: readonly Block[], newId: () => string = randomUUID) {
    this.#root = root;
    this.#layout = layout;
    this.#files = files;
    this.#check = check;
    this.#base = base;
    this.#newId = newId;
  }

  /** The blocks a test may import: those of the repository, then those the scenarios closed created. */
  public get catalog(): Block[] {
    const base = this.#base.filter((block) => !this.#changed.has(block.path));
    return [...base, ...[...this.#changed.values()].flat(), ...this.#kept.map(({ reason: _reason, ...block }) => block)];
  }

  /**
   * The blocks a text of a test imports: of the repository, of the scenarios closed, and of the run of that text.
   *
   * @param testPath - The path of the test, relative to the root of the repository.
   * @param test - The text of the test, as it was proposed with its blocks.
   * @returns The blocks it imports, in the order of the catalogue.
   */
  public async importedBy(testPath: string, test: string): Promise<Block[]> {
    const run = this.#runs.get(test);
    return blocksImported(testPath, test, [...this.catalog, ...(run?.blocks ?? []), ...(run?.changed ?? [])]);
  }

  /**
   * Where a file of blocks given with a test goes.
   *
   * @param block - The file, with the application whose blocks folder it goes to.
   * @returns Its path, relative to the root of the repository.
   */
  public pathOf({ application, file }: Pick<ProposedBlock, "application" | "file">): string {
    return posix.join(this.#layout.appsDir, application, this.#layout.blocksDir, file);
  }

  /** The paths of the files of blocks of the repository the scenarios closed changed. */
  public get changed(): string[] {
    return [...this.#changed.keys()];
  }

  /**
   * Writes the files of blocks given with a run of the test of the scenario open, and checks them: those of an earlier run
   * it no longer gives are put back first.
   *
   * @param applications - The applications the scenario acts on.
   * @param testPath - The path of its test, relative to the root of the repository.
   * @param test - The text of its test.
   * @param proposed - The files of blocks, none when the test creates none.
   * @param changeable - The paths of the files of blocks of the repository the test may change: those the test it repairs imports.
   * @returns Every reason the files are refused for; none when they may run with the test, which they are then written for.
   */
  public async propose(
    applications: readonly string[],
    testPath: string,
    test: string,
    proposed: readonly ProposedBlock[],
    changeable: readonly string[] = [],
  ): Promise<Refusal[]> {
    await this.flush();
    const pathOf = (block: ProposedBlock) => this.pathOf(block);
    const placed = await this.placed(applications, proposed, pathOf, changeable);
    if (placed.length > 0) return placed;
    // Each block created bears its identifier, which keeps its state when its title, its name or its file change.
    const given = new Map(
      await Promise.all(proposed.map(async (block) => [pathOf(block), { ...block, content: await withBlockIds(block.content, this.#newId) }] as const)),
    );
    for (const path of this.#open) if (!given.has(path)) await this.#files.restore(path);
    this.#open.clear();
    if (proposed.length === 0) return [];
    for (const [path, block] of given) {
      await this.#files.write(path, block.content);
      this.#open.add(path);
    }
    const { files, importers } = await blockSources(this.#root, this.#layout);
    const { items, anomalies } = blockCatalog(files, importers);
    const created = items.filter((block) => given.has(block.path) && !changeable.includes(block.path));
    const changed = items.filter((block) => given.has(block.path) && changeable.includes(block.path));
    const refusals = [
      ...this.anomalies(given, files, anomalies),
      ...this.homonyms([...created, ...changed], items),
      ...(await this.unused(given, created, testPath, test)),
    ];
    if (refusals.length > 0) {
      for (const path of this.#open) await this.#files.restore(path);
      this.#open.clear();
      return refusals;
    }
    this.#runs.set(test, {
      files: new Map([...given].map(([path, block]) => [path, block.content])),
      blocks: created,
      changed,
      reasons: new Map([...given].map(([path, block]) => [path, block.reason])),
    });
    return [];
  }

  /**
   * Closes the scenario open with the text of its test kept: the blocks of the run of that text are kept, the files of the
   * others put back, before the next run.
   *
   * @param test - The text kept; none when the scenario keeps no text it wrote.
   * @returns The blocks it created, each with why.
   */
  public settle(test: string | undefined): CreatedBlock[] {
    const run = test === undefined ? undefined : this.#runs.get(test);
    const write = run?.files ?? new Map<string, string>();
    this.#pending = { write, restore: [...this.#open].filter((path) => !write.has(path)) };
    this.#open.clear();
    this.#runs.clear();
    const created = (run?.blocks ?? []).map((block) => ({ ...block, reason: run!.reasons.get(block.path)! }));
    this.#kept.push(...created);
    for (const path of new Set((run?.changed ?? []).map((block) => block.path)))
      this.#changed.set(
        path,
        run!.changed.filter((block) => block.path === path),
      );
    return created.map(({ application, name, title, path, reason }) => ({ application, name, title, path, reason }));
  }

  /** Writes what the scenarios closed kept and puts back what they did not, as they left it. */
  public async flush(): Promise<void> {
    const { write, restore } = this.#pending;
    this.#pending = { write: new Map(), restore: [] };
    for (const path of restore) await this.#files.restore(path);
    for (const [path, content] of write) await this.#files.write(path, content);
  }

  /** What is refused before a file is written: a file out of place, of another name, already there, or whose text the gates refuse. */
  private async placed(
    applications: readonly string[],
    proposed: readonly ProposedBlock[],
    pathOf: (block: ProposedBlock) => string,
    changeable: readonly string[],
  ): Promise<Refusal[]> {
    const refusals: Refusal[] = [];
    const seen = new Set<string>();
    for (const block of proposed) {
      const path = pathOf(block);
      if (!applications.includes(block.application))
        refusals.push({
          code: "BLOCK-PLACE",
          message: `the block file ${block.file} is for ${block.application}, which the scenario does not act on. A block goes to an application the scenario acts on: ${applications.join(", ")}.`,
        });
      else if (!BLOCK_FILE.test(block.file))
        refusals.push({
          code: "BLOCK-PLACE",
          message: `${JSON.stringify(block.file)} is no name of a block file: give a name of lower-case letters, digits and dashes, then .ts, such as quote.ts.`,
        });
      else if (seen.has(path)) refusals.push({ code: "BLOCK-PLACE", message: `${path} is given twice: give each block file once, with all its blocks.` });
      else if (!this.#open.has(path) && !changeable.includes(path) && existsSync(join(this.#root, path)))
        refusals.push({
          code: "BLOCK-FILE",
          message: `${path} already exists in the test repository, and a design never changes a block file it did not create, but one the test it repairs imports. Import its blocks, or put the new ones in a file of another name.`,
        });
      else refusals.push(...(await this.#check(path, block.content)).map((message) => ({ code: "BLOCK-CODE", message: `${path}: ${message}` })));
      seen.add(path);
    }
    return refusals;
  }

  /** What the catalogue keeps apart in the files given: a file that does not parse, a function that is no block, a test imported. */
  private anomalies(given: ReadonlyMap<string, ProposedBlock>, files: BlockSources["files"], anomalies: readonly BlockAnomaly[]): Refusal[] {
    const refusals: Refusal[] = [];
    for (const path of given.keys()) {
      // Each file given was written, and is read.
      const file = files.find((candidate) => candidate.path === path)!;
      if (file.unreadable === true) {
        refusals.push({ code: "BLOCK-SYNTAX", message: `${path} does not parse as TypeScript: fix its syntax.` });
        continue;
      }
      if (file.functions.length === 0)
        refusals.push({
          code: "BLOCK-STEP",
          message: `${path} exports no function: a block file exports each block, a function whose body returns its step, await test.step("Title", async () => { … }).`,
        });
      for (const anomaly of anomalies.filter((candidate) => candidate.path === path))
        if (anomaly.kind === "not_a_step")
          refusals.push({
            code: "BLOCK-STEP",
            message: `${anomaly.name} of ${path} does not return its step: a block's body returns await test.step("<what it does>", async () => { … }), with a written title, which the report names.`,
          });
        else if (anomaly.kind === "duplicate_id")
          refusals.push({
            code: "BLOCK-ID",
            message: `${anomaly.name} of ${path} bears the identifier @oqas-id ${anomaly.id} of another block: leave the tag @oqas-id out of a block created, which is given its own.`,
          });
        else if (anomaly.kind === "imports_test")
          refusals.push({ code: "BLOCK-IMPORT", message: `${path} imports ${anomaly.imported}, a file of tests: a block imports no test.` });
    }
    return refusals;
  }

  /** The blocks given that bear the name of another block of their application, or the title of another block of the repository. */
  private homonyms(created: readonly Block[], items: readonly Block[]): Refusal[] {
    return created.flatMap((block) => {
      const others = items.filter((other) => other !== block);
      const named = others.find((other) => other.application === block.application && other.name === block.name);
      const titled = others.find((other) => other.title === block.title);
      const told = (other: Block) => `${other.name}${other.signature}, step "${other.title}", in ${other.path}`;
      return [
        ...(named === undefined
          ? []
          : [
              {
                code: "BLOCK-NAME",
                message: `the block ${block.name} of ${block.path} has the name of ${told(named)}. When it does the same, import that one; otherwise give it a name of its own.`,
              },
            ]),
        ...(titled === undefined
          ? []
          : [
              {
                code: "BLOCK-TITLE",
                message: `the step of ${block.name} of ${block.path} has the title of ${told(titled)}, and reports could not tell them apart. When it does the same, import that one; otherwise give its step a title of its own.`,
              },
            ]),
      ];
    });
  }

  /** The files given whose blocks the test does not import. */
  private async unused(given: ReadonlyMap<string, ProposedBlock>, created: readonly Block[], testPath: string, test: string): Promise<Refusal[]> {
    const imported = new Set((await blocksImported(testPath, test, created)).map((block) => block.path));
    return [...given.keys()]
      .filter((path) => created.some((block) => block.path === path) && !imported.has(path))
      .map((path) => ({
        code: "BLOCK-UNUSED",
        message: `the test does not import ${path}: a block file is created for the test that calls its blocks. Import it from "${relativeModule(testPath, path)}", or leave it out.`,
      }));
  }
}
