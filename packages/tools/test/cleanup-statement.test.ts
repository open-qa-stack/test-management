import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { cleanupStatement } from "../src/postgresql/cleanup-statement.ts";

describe("a statement of a cleanup", () => {
  it("is a DELETE or an UPDATE of one table, kept to rows by a WHERE, read with its table", () => {
    assert.deepEqual(cleanupStatement("  DELETE FROM customers WHERE name = 'Oqas Ada'  "), {
      sql: "DELETE FROM customers WHERE name = 'Oqas Ada'",
      kind: "delete",
      table: "public.customers",
    });
    assert.deepEqual(cleanupStatement(`update ONLY "Sales"."Order Lines" set status = 'OPEN' where id = 'o1'`), {
      sql: `update ONLY "Sales"."Order Lines" set status = 'OPEN' where id = 'o1'`,
      kind: "update",
      table: "Sales.Order Lines",
    });
    assert.equal((cleanupStatement("DELETE FROM Billing . Invoices WHERE ref = 'x'") as { table: string }).table, "billing.invoices");
  });

  it("reads no word in a literal string, a quoted name or a comment", () => {
    assert.ok("sql" in cleanupStatement(`DELETE FROM notes WHERE body = 'drop; truncate' AND "insert" = 'x' -- where; drop\n AND id = 1`));
    assert.ok("sql" in cleanupStatement("DELETE FROM notes WHERE id = 1 /* TRUNCATE; */"));
  });

  it("is refused when it is another statement, holds a semicolon or a forbidden word, or has no WHERE", () => {
    const refused = (text: string) => (cleanupStatement(text) as { error: string }).error;
    assert.equal(refused("TRUNCATE customers"), "A statement of a cleanup is one DELETE FROM or UPDATE of one table.");
    assert.equal(refused("SELECT 1"), "A statement of a cleanup is one DELETE FROM or UPDATE of one table.");
    assert.equal(refused("DELETE FROM a WHERE id = 1; DROP TABLE a"), "A statement of a cleanup holds no semicolon: give each statement apart.");
    assert.equal(
      refused("DELETE FROM a WHERE id IN (WITH x AS (INSERT INTO b VALUES (1)) SELECT 1)"),
      "A statement of a cleanup holds no INSERT: it deletes or updates rows, and nothing else.",
    );
    assert.equal(
      refused("DELETE FROM a WHERE id = 1 returning *"),
      "A statement of a cleanup holds no RETURNING: it deletes or updates rows, and nothing else.",
    );
    assert.equal(refused("DELETE FROM customers"), "A statement of a cleanup has a WHERE that keeps it to the rows the test wrote.");
    assert.equal(refused("UPDATE customers SET note = 'where'"), "A statement of a cleanup has a WHERE that keeps it to the rows the test wrote.");
  });
});
