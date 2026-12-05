import { randomUUID } from "node:crypto";
import { access, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { relativeModule, TestRepository } from "@open-qa-stack/agents";
import {
  BrowsingRefusedError,
  recordingBlock,
  resolvedConfig,
  UnknownRecordingError,
  type Block,
  type ConfigurationQueries,
  type RecordingStorePort,
} from "@open-qa-stack/domain";
import type { RepositoryBlocks } from "../blocks/repository-blocks.ts";
import { NoRepositoryError } from "../sessions/no-repository-error.ts";
import { gitRefusal } from "../tests/git-refusal.ts";

/** The module a block imports its `test` from when the repository shares no fixtures: Playwright itself. */
const PLAYWRIGHT = "@playwright/test";

/** What the blocks made from recordings need of their host. */
export interface RecordingBlocksHost {
  /** Absolute path of the test repository, which the blocks are written to; `undefined` for a host that has none. */
  readonly repository: string | undefined;
  readonly configuration: ConfigurationQueries;
  readonly recordings: Pick<RecordingStorePort, "get">;
  /** The catalogue of the blocks, which a block made joins. */
  readonly blocks: Pick<RepositoryBlocks, "catalog" | "refresh">;
  /** Gives the identifier of each block made; a random UUID by default. */
  readonly newId?: () => string;
}

/**
 * The blocks a person makes of the recordings of their navigation: each is written to the blocks folder of the
 * application of its recording, committed to the branch the test repository is on, and joins the catalogue.
 */
export class RecordingBlocks {
  readonly #host: RecordingBlocksHost;

  /** @param host - What the blocks need. */
  constructor(host: RecordingBlocksHost) {
    this.#host = host;
  }

  /**
   * Makes a block of a recording.
   *
   * @remarks
   * The block imports its `test` from the fixtures the tests share, else from Playwright. Its file is committed alone,
   * and put back as it was when git refuses it.
   *
   * @param id - The identifier of the recording.
   * @param title - The title of the block, as reports give its step.
   * @returns The block, as the catalogue gives it.
   * @throws {@link NoRepositoryError} for a host without a test repository.
   * @throws {@link UnknownRecordingError} for a recording the instance does not keep.
   * @throws {@link BrowsingRefusedError} saying what to do, for an instance without a configuration in force, a title that
   * names no block, or the name or the title
   * of a block the repository has, a file already there, and a test repository git cannot commit to.
   */
  async make(id: string, title: string): Promise<Block> {
    const root = this.#host.repository;
    if (root === undefined) throw new NoRepositoryError("No block can be made");
    const recording = await this.#host.recordings.get(id);
    if (recording === undefined) throw new UnknownRecordingError(id);
    const revision = await this.#host.configuration.inForce();
    if (revision === undefined) throw new BrowsingRefusedError("The instance has no configuration in force, which says where the blocks go: save one first.");
    const { repository, design } = resolvedConfig(revision.document);
    const folder = posix.join(repository.appsDir, recording.application, repository.blocksDir);
    const fixtures = design.architecture === "standalone" ? undefined : design.fixturesFile;
    const shared = fixtures !== undefined && (await exists(join(root, fixtures)));
    const importOf = (file: string) => (shared ? relativeModule(posix.join(folder, file), fixtures) : PLAYWRIGHT);
    const block = recordingBlock(recording.steps, title, importOf, (this.#host.newId ?? randomUUID)());
    const path = posix.join(folder, block.file);
    const { items } = await this.#host.blocks.catalog();
    const twin = items.find((other) => (other.application === recording.application && other.name === block.name) || other.title === block.title);
    if (twin !== undefined)
      throw new BrowsingRefusedError(`The block ${twin.name} of ${twin.path} already has that name or that title: give this one a title of its own.`);
    if (await exists(join(root, path))) throw new BrowsingRefusedError(`${path} is already in the test repository: give the block a title of its own.`);
    const tests = new TestRepository(root);
    const problem = await tests.fileProblem(path);
    if (problem !== undefined) throw new BrowsingRefusedError(problem);
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, block.content);
    try {
      await tests.commitFile(path, `test: add the block "${block.title}" from a recording`);
    } catch (error) {
      await rm(target);
      throw new BrowsingRefusedError(`git refused to commit ${path}, which is not written: ${gitRefusal(error)}`);
    }
    const catalog = await this.#host.blocks.refresh();
    return catalog.items.find((made) => made.path === path && made.name === block.name)!;
  }
}

/** Whether a path is there. */
const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );
