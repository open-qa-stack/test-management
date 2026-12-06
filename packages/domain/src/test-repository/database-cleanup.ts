/** Path of the file a test imports to run its cleanup in a database, relative to the root of the test repository. */
export const DATABASE_CLEANUP_FILE = "database-cleanup.ts";

/** The packages a test repository installs, at exact versions, for the tests whose cleanup runs SQL. */
export const DATABASE_CLEANUP_PACKAGES = ["pg@8.23.1", "@types/pg@8.23.1"];

/**
 * The file a test imports to run its cleanup in a PostgreSQL database at its end: with `pg`, in one transaction, kept
 * only when no statement touches more rows than its trial did when the test was designed; rolled back otherwise, the
 * hook failing with why. It needs nothing of the harness: the tests run with Playwright alone.
 */
export const DATABASE_CLEANUP = `import pg from "pg";

/** A statement of the cleanup of a test, with the most rows it may touch: those it touched when the harness tried it. */
export interface CleanupStep {
  sql: string;
  rows: number;
}

/**
 * Runs the cleanup of a test in the PostgreSQL database whose connection string the variable holds, in one
 * transaction: committed when no statement touched more rows than its trial, rolled back otherwise.
 */
export async function cleanDatabase(variable: string, steps: readonly CleanupStep[]): Promise<void> {
  const connectionString = process.env[variable];
  if (connectionString === undefined || connectionString === "") throw new Error(\`The cleanup needs \${variable}, the connection string of the database, which is not set.\`);
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    // A cleanup that would wait on another transaction gives up rather than block it.
    await client.query("SET LOCAL lock_timeout = 2000");
    for (const { sql, rows } of steps) {
      const touched = (await client.query(\`\${sql} RETURNING 1\`)).rowCount ?? 0;
      if (touched > rows) throw new Error(\`The cleanup touched \${touched} rows with \${sql}, more than the \${rows} of its trial: nothing was kept.\`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
`;
