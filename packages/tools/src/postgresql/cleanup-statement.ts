/** Most statements a cleanup holds. */
export const MAX_CLEANUP_STATEMENTS = 20;

/** A statement that removes or puts back what a test wrote, as a cleanup may hold it. */
export interface CleanupStatement {
  /** The statement, trimmed, without `RETURNING`. */
  readonly sql: string;
  /** Whether it deletes rows or updates them. */
  readonly kind: "delete" | "update";
  /** The table it writes on, as `schema.table`, `public` when it names none. */
  readonly table: string;
}

/** A name of SQL, plain or quoted. */
const NAME = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*)`;
/** How a statement of a cleanup starts: the table it deletes from or updates. */
const HEAD = new RegExp(String.raw`^(DELETE\s+FROM|UPDATE)\s+(?:ONLY\s+)?(${NAME})(?:\s*\.\s*(${NAME}))?(?=\s|$)`, "i");
/** A literal string, a quoted name or a comment: what the checks of the words of a statement leave out. */
const QUOTED = /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g;
/** Words a cleanup never holds: another statement, a change of the schema, or of the rights. */
const FORBIDDEN = /\b(?:DROP|TRUNCATE|ALTER|CREATE|GRANT|REVOKE|COPY|INSERT|MERGE|CALL|DO|EXECUTE|VACUUM|LOCK|RETURNING)\b/i;

/**
 * Reads a statement of a cleanup: one `DELETE` or `UPDATE`, on one table, kept to rows by a `WHERE`.
 *
 * @remarks
 * A cleanup removes what a test created, or puts back what it changed: nothing else. A statement that holds a
 * semicolon, a word that changes the schema or the rights, another statement, or no `WHERE`, is refused before it
 * reaches the database. The words in literal strings, quoted names and comments are not read.
 *
 * @param text - The statement, as the agent wrote it.
 * @returns The statement read, or why it is refused.
 */
export function cleanupStatement(text: string): CleanupStatement | { readonly error: string } {
  const sql = text.trim();
  const words = sql.replace(QUOTED, " ");
  const head = HEAD.exec(sql);
  if (head === null) return { error: "A statement of a cleanup is one DELETE FROM or UPDATE of one table." };
  if (words.includes(";")) return { error: "A statement of a cleanup holds no semicolon: give each statement apart." };
  const forbidden = FORBIDDEN.exec(words);
  if (forbidden !== null) return { error: `A statement of a cleanup holds no ${forbidden[0].toUpperCase()}: it deletes or updates rows, and nothing else.` };
  if (!/\bWHERE\b/i.test(words)) return { error: "A statement of a cleanup has a WHERE that keeps it to the rows the test wrote." };
  const [schema, table] = head[3] === undefined ? ["public", head[2]!] : [head[2]!, head[3]];
  return { sql, kind: /^DELETE/i.test(head[1]!) ? "delete" : "update", table: `${unquoted(schema)}.${unquoted(table)}` };
}

/** A name of SQL as the catalog writes it: a quoted name as it is, a plain one in lower case. */
function unquoted(name: string): string {
  return name.startsWith('"') ? name.slice(1, -1).replace(/""/g, '"') : name.toLowerCase();
}
