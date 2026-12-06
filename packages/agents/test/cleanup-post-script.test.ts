import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import type { ProposedCleanup } from "../src/designer/design-state.ts";
import { CleanupPostScript, npmInstall } from "../src/designer/cleanup-post-script.ts";

const SQL = "DELETE FROM orders WHERE reference = 'say \"hi\"'";
const CLEANUP: ProposedCleanup = {
  source: "shop-db",
  variable: "SHOP_DB_URL",
  statements: [SQL],
  trial: {
    statements: [{ sql: SQL, kind: "delete", table: "public.orders", rows: 2, shown: [] }],
    effects: [{ table: "public.orders", inserted: 0, updated: 0, deleted: 2 }],
  },
  at: "2026-12-06T10:00:00.000Z",
};
const step = (sql: string, rows: number) => `{ sql: ${JSON.stringify(sql)}, rows: ${rows} }`;
const calling = (...steps: string[]) => `test.afterAll(async () => {\n  await cleanDatabase("SHOP_DB_URL", [${steps.join(", ")}]);\n});\n`;

describe("the post-script of a test that cleans a database with SQL", () => {
  it("imports the file of the cleanups from where the test is, and runs each statement tried with its rows", () => {
    const text = CleanupPostScript.text("apps/shop/tests/orders.spec.ts", CLEANUP);
    assert.equal(
      text,
      [
        'import { cleanDatabase } from "../../../database-cleanup.ts";',
        "",
        "test.afterAll(async () => {",
        '  await cleanDatabase("SHOP_DB_URL", [',
        `    ${step(SQL, 2)},`,
        "  ]);",
        "});",
      ].join("\n"),
    );
    assert.match(CleanupPostScript.text("root.spec.ts", CLEANUP), /from "\.\/database-cleanup\.ts"/);
    assert.deepEqual(CleanupPostScript.errors(text, CLEANUP), []);
    assert.equal(CleanupPostScript.runs(text, CLEANUP), true);
  });

  it("finds nothing wrong in a test that runs no cleanup, which does not run the one kept", () => {
    assert.deepEqual(CleanupPostScript.errors("test('x', () => {});", undefined), []);
    assert.equal(CleanupPostScript.runs("test('x', () => {});", CLEANUP), false);
  });

  it("refuses SQL no trial kept, more rows than its trial, and a cleanup written otherwise", () => {
    assert.match(CleanupPostScript.errors(calling(step(SQL, 1)), undefined)[0]!, /no trial of try_cleanup kept its statements/);
    assert.deepEqual(CleanupPostScript.errors(calling(step(SQL, 1)), CLEANUP), []);
    assert.deepEqual(CleanupPostScript.errors(calling(step(SQL, 3), step("DELETE FROM orders", 1)), CLEANUP), [
      `its cleanup lets ${SQL} touch 3 rows, more than the 2 of its trial.`,
      "its cleanup runs DELETE FROM orders, which no trial of try_cleanup kept.",
    ]);
    const otherwise = [
      calling(),
      calling(`{ sql: \`${SQL}\`, rows: 1 }`),
      calling(step(SQL, 1), `{ sql: "x", rows: n }`),
      calling(step(SQL, 1)).replace("SHOP_DB_URL", "OTHER_URL"),
    ];
    for (const content of otherwise)
      assert.match(CleanupPostScript.errors(content, CLEANUP)[0]!, /^its cleanup is not written as the harness gives it\. Write it as follows:\n/);
  });

  it("writes the file of the cleanups, and installs its packages once, keeping the manifests to put back", async () => {
    const root = mkdtempSync(join(tmpdir(), "post-script-"));
    writeFileSync(join(root, "package.json"), '{ "dependencies": { "pg": "8.23.1" } }\n');
    const writes: string[] = [];
    const remembered: string[] = [];
    const files = { write: async (path: string) => void writes.push(path), remember: async (path: string) => void remembered.push(path) };
    const installed: (readonly string[])[] = [];
    const postScript = new CleanupPostScript(root, files, async (packages) => void installed.push(packages));
    assert.equal(await postScript.ready(), undefined);
    assert.deepEqual([writes, remembered, installed], [["database-cleanup.ts"], [], []]);
    const bare = mkdtempSync(join(tmpdir(), "post-script-"));
    assert.equal(await new CleanupPostScript(bare, files, async (packages) => void installed.push(packages)).ready(), undefined);
    assert.deepEqual([remembered, installed], [["package.json", "package-lock.json"], [["pg@8.23.1", "@types/pg@8.23.1"]]]);
  });

  it("installs with npm in the test repository", async () => {
    const root = mkdtempSync(join(tmpdir(), "post-script-"));
    writeFileSync(join(root, "package.json"), '{ "name": "tests", "version": "0.0.0", "private": true }\n');
    await npmInstall(root)([]);
    assert.ok(JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")));
  });
});
