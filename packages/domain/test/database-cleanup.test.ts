import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, it } from "vitest";
import { DATABASE_CLEANUP, DATABASE_CLEANUP_FILE } from "../src/index.ts";

/** A test repository holding the file of the cleanups, and a `pg` whose client notes each query and touches the rows the test sets. */
const root = mkdtempSync(join(tmpdir(), "database-cleanup-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
writeFileSync(join(root, "package.json"), '{ "type": "module" }\n');
writeFileSync(join(root, DATABASE_CLEANUP_FILE), DATABASE_CLEANUP);
mkdirSync(join(root, "node_modules", "pg"), { recursive: true });
writeFileSync(join(root, "node_modules", "pg", "package.json"), '{ "name": "pg", "type": "module", "main": "index.js" }\n');
writeFileSync(
  join(root, "node_modules", "pg", "index.js"),
  `export default { Client: class {
  constructor(options) { globalThis.pgFake.connected.push(options.connectionString); }
  async connect() {}
  async query(sql) { globalThis.pgFake.queries.push(sql); return { rowCount: sql.endsWith("RETURNING 1") ? globalThis.pgFake.rows : null }; }
  async end() { globalThis.pgFake.queries.push("END"); }
} };\n`,
);

interface Fake {
  connected: string[];
  queries: string[];
  rows: number;
}
const fake = (rows: number): Fake => ((globalThis as unknown as { pgFake: Fake }).pgFake = { connected: [], queries: [], rows });
const { cleanDatabase } = (await import(pathToFileURL(join(root, DATABASE_CLEANUP_FILE)).href)) as {
  cleanDatabase: (variable: string, steps: { sql: string; rows: number }[]) => Promise<void>;
};
const SQL = "DELETE FROM orders WHERE reference = 'x'";

describe("the file a test runs its cleanup with", () => {
  it("runs the statements in one transaction, and commits when none touched more rows than its trial", async () => {
    process.env["CLEANUP_DB_URL"] = "postgres://shop";
    const pg = fake(1);
    await cleanDatabase("CLEANUP_DB_URL", [{ sql: SQL, rows: 1 }]);
    assert.deepEqual(pg.connected, ["postgres://shop"]);
    assert.deepEqual(pg.queries, ["BEGIN", "SET LOCAL lock_timeout = 2000", `${SQL} RETURNING 1`, "COMMIT", "END"]);
  });

  it("rolls back and fails when a statement touches more rows than its trial", async () => {
    const pg = fake(3);
    await assert.rejects(
      cleanDatabase("CLEANUP_DB_URL", [{ sql: SQL, rows: 1 }]),
      /The cleanup touched 3 rows with .*, more than the 1 of its trial: nothing was kept\./,
    );
    assert.deepEqual(pg.queries.slice(-2), ["ROLLBACK", "END"]);
  });

  it("fails without reaching a database when its variable is not set", async () => {
    const pg = fake(0);
    await assert.rejects(cleanDatabase("MISSING_DB_URL", []), /The cleanup needs MISSING_DB_URL, the connection string of the database, which is not set\./);
    process.env["EMPTY_DB_URL"] = "";
    await assert.rejects(cleanDatabase("EMPTY_DB_URL", []), /EMPTY_DB_URL/);
    assert.deepEqual(pg.connected, []);
  });
});
