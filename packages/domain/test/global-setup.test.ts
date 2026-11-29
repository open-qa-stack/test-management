import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "vitest";
import { CONFIG_FILE_NAME, ENVIRONMENT_VARIABLE, GLOBAL_SETUP, GLOBAL_SETUP_FILE } from "../src/index.ts";

/** A test repository holding the setup and a configuration, whose commands each write a file named after it. */
function repository(applications: unknown[]): string {
  const root = mkdtempSync(join(tmpdir(), "oqas-setup-"));
  writeFileSync(join(root, GLOBAL_SETUP_FILE), GLOBAL_SETUP);
  writeFileSync(join(root, CONFIG_FILE_NAME), JSON.stringify({ applications }));
  return root;
}

/** Runs the setup of a test repository as Playwright does, before each run. */
async function setUp(root: string): Promise<void> {
  const loaded = (await import(join(root, GLOBAL_SETUP_FILE))) as { default: () => void };
  loaded.default();
}

const roots: string[] = [];

afterEach(() => {
  delete process.env[ENVIRONMENT_VARIABLE];
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("the setup Playwright runs before each run of the tests", () => {
  it("runs, in the test repository, the command of each environment the tests run against, or else that of its application", async () => {
    const root = repository([
      { id: "shop", resetCommand: "echo shop > shop.txt", environments: [{ name: "local" }, { name: "staging", resetCommand: "echo staging > staging.txt" }] },
      { id: "desk", environments: [{ name: "local", resetCommand: "echo desk > desk.txt" }] },
      { id: "ledger", environments: [{ name: "local" }] },
      { id: "archive", resetCommand: "echo archive > archive.txt", environments: [{ name: "staging" }] },
    ]);
    roots.push(root);
    process.env[ENVIRONMENT_VARIABLE] = "local";
    await setUp(root);
    assert.deepEqual(
      ["shop", "staging", "desk", "archive"].map((name) => existsSync(join(root, `${name}.txt`))),
      [true, false, true, false],
    );
    assert.equal(readFileSync(join(root, "shop.txt"), "utf8").trim(), "shop");
  });

  it("resets nothing when no environment is named, and stops the run with what a command that fails wrote", async () => {
    const root = repository([{ id: "shop", resetCommand: "echo the database is down >&2; exit 3", environments: [{ name: "local" }] }]);
    roots.push(root);
    await setUp(root);
    process.env[ENVIRONMENT_VARIABLE] = "local";
    await assert.rejects(setUp(root), /the database is down/);
  });
});
