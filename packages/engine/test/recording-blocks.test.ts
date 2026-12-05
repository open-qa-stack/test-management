import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vitest";
import { BrowsingRefusedError, UnknownRecordingError, type OqasConfig, type Recording } from "@open-qa-stack/domain";
import { NoRepositoryError, RecordingBlocks, RepositoryBlocks } from "../src/index.ts";
import { MemoryBlockCatalogStore } from "./support/memory-block-catalog-store.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";

/** A configuration of the shop, whose tests share the fixtures of the folder of the applications, as by default. */
const DOCUMENT = {
  formatVersion: 1,
  applications: [{ id: "shop", name: "Shop", type: "api", authentication: { method: "none" }, environments: [{ name: "local" }] }],
  knowledge: [],
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as OqasConfig;

const ID = "7a1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";
const AT = "2026-12-05T03:00:00.000Z";
const PAGE = { url: "http://localhost:3000/", title: "Shop" };

/** A recording of the shop: it opens the quotes, then fills the city, marked to vary. */
const RECORDING: Recording = {
  id: "r-1",
  application: "shop",
  environment: "local",
  startedAt: AT,
  stoppedAt: AT,
  steps: [
    { number: 1, kind: "open", at: AT, page: PAGE, value: "/quotes", code: 'await page.goto("/quotes");' },
    {
      number: 2,
      kind: "fill",
      at: AT,
      page: PAGE,
      locator: 'page.getByLabel("City")',
      value: "Lyon",
      code: 'await page.getByLabel("City").fill("Lyon");',
      mark: { kind: "varied" },
    },
  ],
};

/** The block the shop already has, its file and one that holds none. */
const FILES = {
  "apps/shared/fixtures.ts": "export {};\n",
  "apps/shop/blocks/quote.ts":
    'import { test } from "@playwright/test";\n/** Asks a quote. */\nexport const askQuote = () => test.step("Ask a quote", async () => {});\n',
  "apps/shop/blocks/check-out.ts": "export const LIMIT = 3;\n",
};

/** Runs git in a repository, and gives what it printed. */
const git = (root: string, ...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8" });

/** A git repository of tests with the files given, committed on `main`, and the blocks made of its recordings under the configuration given. */
async function blocks(document: OqasConfig = DOCUMENT, files: Readonly<Record<string, string>> = FILES, committed = true) {
  const root = mkdtempSync(join(tmpdir(), "oqas-recording-blocks-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  if (committed) {
    git(root, "init", "-q", "-b", "main");
    git(root, "config", "user.name", "Tester");
    git(root, "config", "user.email", "tester@example.com");
    git(root, "add", "-A");
    git(root, "commit", "-q", "--allow-empty", "-m", "test: add the shop");
  }
  const configuration = new MemoryConfigurationStore();
  await configuration.record({ origin: "file", fileDigest: "a1", document }, 0);
  const catalog = new RepositoryBlocks({ repository: root, configuration, executions: new MemoryExecutionStore(), catalogs: new MemoryBlockCatalogStore() });
  const recordings = { get: (id: string) => Promise.resolve(id === RECORDING.id ? RECORDING : undefined) };
  const host = { repository: root, configuration, recordings, blocks: catalog };
  return { root, host, made: new RecordingBlocks({ ...host, newId: () => ID }) };
}

describe("the blocks a person makes of their recordings", () => {
  it("writes the block to the blocks folder of the application, importing the fixtures the tests share, commits it, and gives it from the catalogue", async () => {
    const { root, made } = await blocks();
    const block = await made.make("r-1", " Request a  quote ");
    assert.deepEqual(
      { id: block.id, name: block.name, title: block.title, path: block.path, signature: block.signature },
      {
        id: ID,
        name: "requestAQuote",
        title: "Request a quote",
        path: "apps/shop/blocks/request-a-quote.ts",
        signature: "(page: Page, { city }: { city: string; }) => Promise<void>",
      },
    );
    assert.match(readFileSync(join(root, block.path), "utf8"), /^import \{ test, type Page \} from "\.\.\/\.\.\/shared\/fixtures\.ts";\n/);
    assert.equal(git(root, "log", "-1", "--format=%s"), 'test: add the block "Request a quote" from a recording\n');
    assert.equal(git(root, "status", "--porcelain"), "");
  });

  it("imports Playwright when the tests share no fixtures, or stand alone", async () => {
    const standalone = await blocks({ ...DOCUMENT, design: { architecture: "standalone" } } as OqasConfig);
    const alone = await standalone.made.make("r-1", "Request a quote");
    assert.match(readFileSync(join(standalone.root, alone.path), "utf8"), /from "@playwright\/test";/);
    const bare = await blocks(DOCUMENT, {});
    const block = await bare.made.make("r-1", "Request a quote");
    assert.equal(block.path, "apps/shop/blocks/request-a-quote.ts");
    assert.match(readFileSync(join(bare.root, block.path), "utf8"), /from "@playwright\/test";/);
  });

  it("is refused without a test repository, for a recording not kept, and a block of the name or the title of another, or whose file is there", async () => {
    const { made } = await blocks();
    const unread = { catalog: () => Promise.reject(new Error("unread")), refresh: () => Promise.reject(new Error("unread")) };
    const kept = { get: () => Promise.resolve(RECORDING) };
    const none = new RecordingBlocks({ repository: undefined, configuration: new MemoryConfigurationStore(), recordings: kept, blocks: unread });
    await assert.rejects(none.make("r-1", "Request a quote"), NoRepositoryError);
    const unconfigured = new RecordingBlocks({ repository: tmpdir(), configuration: new MemoryConfigurationStore(), recordings: kept, blocks: unread });
    await assert.rejects(
      unconfigured.make("r-1", "Request a quote"),
      /The instance has no configuration in force, which says where the blocks go: save one first\./,
    );
    await assert.rejects(made.make("r-2", "Request a quote"), UnknownRecordingError);
    await assert.rejects(
      made.make("r-1", "Ask a quote"),
      (error) =>
        error instanceof BrowsingRefusedError &&
        error.message === "The block askQuote of apps/shop/blocks/quote.ts already has that name or that title: give this one a title of its own.",
    );
    await assert.rejects(made.make("r-1", "Ask quote!"), /The block askQuote of apps\/shop\/blocks\/quote\.ts already has that name or that title/);
    await assert.rejects(
      made.make("r-1", "Check out"),
      /apps\/shop\/blocks\/check-out\.ts is already in the test repository: give the block a title of its own\./,
    );
  });

  it("is refused, and nothing written, where git cannot commit it", async () => {
    const loose = await blocks(DOCUMENT, FILES, false);
    await assert.rejects(
      loose.made.make("r-1", "Request a quote"),
      (error) => error instanceof BrowsingRefusedError && /is not the root of a git repository with a commit/.test(error.message),
    );
    const hooked = await blocks();
    writeFileSync(join(hooked.root, ".git", "hooks", "pre-commit"), "#!/bin/sh\necho 'no blocks today' >&2\nexit 1\n");
    chmodSync(join(hooked.root, ".git", "hooks", "pre-commit"), 0o755);
    // Its identifier is a random UUID when none is given.
    await assert.rejects(
      new RecordingBlocks(hooked.host).make("r-1", "Request a quote"),
      (error) =>
        error instanceof BrowsingRefusedError &&
        error.message === "git refused to commit apps/shop/blocks/request-a-quote.ts, which is not written: no blocks today",
    );
    assert.equal(existsSync(join(hooked.root, "apps/shop/blocks/request-a-quote.ts")), false);
    assert.equal(git(hooked.root, "status", "--porcelain"), "");
  });
});
