import type { Node } from "@vscode/tree-sitter-wasm";
import { BLOCK_ID_TAG, blockIdOf } from "@open-qa-stack/domain";
import { parseSource } from "./syntax-parser.ts";

/** The values a function is given as, in a declaration of a variable. */
const FUNCTIONS = new Set(["arrow_function", "function_expression", "function"]);

/** A tag of a documentation comment: its name, without its `@`, then its text up to the end of its line. */
const TAG = /^\s*(?:\/\*\*|\*)?\s*@(\S+)[ \t]*(.*)$/gm;

/**
 * Gives each function a file of blocks exports its identifier, when it bears none, as the tag `@oqas-id <uuid>` of its
 * documentation comment: written in the comment it has, or in one written for it. The rest of the file is kept as it
 * is, to the character.
 *
 * @remarks
 * A function is one exported by its own declaration, `export function`, or by a constant declared alone, `export
 * const name = …`; a declaration of several constants gives none its identifier, which they would share.
 *
 * @param text - The text of the file, in TypeScript.
 * @param newId - Gives a new identifier.
 * @returns The new text; the same when each function bears its identifier, or the text does not parse.
 */
export async function withBlockIds(text: string, newId: () => string): Promise<string> {
  // The extension picks the TypeScript grammar, which always exists.
  const tree = (await parseSource("blocks.ts", text))!;
  try {
    if (tree.rootNode.hasError) return text;
    // Each identifier is given in the order of the functions, and written from the end, where no place has moved.
    return tree.rootNode.namedChildren
      .filter((node) => node!.type === "export_statement" && exportsOneFunction(node!))
      .flatMap((statement) => idSplice(text, statement!, newId) ?? [])
      .toReversed()
      .reduce((written, { start, end, put }) => written.slice(0, start) + put + written.slice(end), text);
  } finally {
    tree.delete();
  }
}

/** Whether an export declares one function: a function declared, or a constant alone given one. */
function exportsOneFunction(statement: Node): boolean {
  const declaration = statement.childForFieldName("declaration");
  if (declaration?.type === "function_declaration") return true;
  if (declaration?.type !== "lexical_declaration") return false;
  const declarators = declaration.namedChildren.filter((child) => child!.type === "variable_declarator");
  return declarators.length === 1 && FUNCTIONS.has(declarators[0]!.childForFieldName("value")?.type ?? "");
}

/** A part of the text replaced by another. */
interface Splice {
  readonly start: number;
  readonly end: number;
  readonly put: string;
}

/** What writes the identifier of an export: its comment rewritten, or one written before it; none when it bears one. */
function idSplice(text: string, statement: Node, newId: () => string): Splice | undefined {
  const comment = documentationOf(statement, text);
  const lineStart = text.lastIndexOf("\n", statement.startIndex - 1) + 1;
  const indent = /^[ \t]*/.exec(text.slice(lineStart))![0];
  if (comment === undefined) return { start: statement.startIndex, end: statement.startIndex, put: `/** @${BLOCK_ID_TAG} ${newId()} */\n${indent}` };
  if (blockIdOf([...comment.text.matchAll(TAG)].map(([, name, tagText]) => ({ name: name!, text: tagText!.replace(/\*\/\s*$/, "") }))) !== undefined)
    return undefined;
  const tag = `${indent} * @${BLOCK_ID_TAG} ${newId()}\n${indent} */`;
  const body = comment.text.slice(3, -2);
  const put = body.includes("\n") ? `/**${body.trimEnd()}\n${indent} *\n${tag}` : `/**\n${indent} * ${body.trim()}\n${indent} *\n${tag}`;
  return { start: comment.startIndex, end: comment.endIndex, put };
}

/** The documentation comment right before a statement, with nothing but blanks between them; none without one. */
function documentationOf(statement: Node, text: string): Node | undefined {
  const comment = statement.previousSibling;
  return comment?.type === "comment" && comment.text.startsWith("/**") && text.slice(comment.endIndex, statement.startIndex).trim() === ""
    ? comment
    : undefined;
}
