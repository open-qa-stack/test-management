import { relayOf, type CalledArgument, type ImportedCall, type JourneyCode, type RelayStep, type WrittenExpression } from "@open-qa-stack/domain";
import type { Node } from "@vscode/tree-sitter-wasm";
import { parseSource } from "./syntax-parser.ts";

/** A function a file imports by name: the module it is imported from, and the name the module exports it under. */
interface NamedImport {
  readonly module: string;
  readonly name: string;
}

/** The functions a file imports by name, by the name the file calls them: `import { a, b as c } from "…"`. */
function namedImports(root: Node): Map<string, NamedImport> {
  const imported = new Map<string, NamedImport>();
  for (const statement of root.namedChildren) {
    const source = statement!.type === "import_statement" ? statement!.childForFieldName("source") : null;
    const named = statement!.namedChildren.find((child) => child!.type === "import_clause")?.namedChildren.find((child) => child!.type === "named_imports");
    if (source === null || named === undefined || named === null) continue;
    for (const specifier of named.namedChildren) {
      const name = specifier!.childForFieldName("name")!.text;
      imported.set(specifier!.childForFieldName("alias")?.text ?? name, { module: source.text.slice(1, -1), name });
    }
  }
  return imported;
}

/** An expression, with the identifier it starts with: itself, or the object a member, a call or an index starts from. */
function written(node: Node): WrittenExpression {
  let start = node;
  while (["member_expression", "subscript_expression", "call_expression", "non_null_expression"].includes(start.type))
    start = (start.childForFieldName("object") ?? start.childForFieldName("function") ?? start.namedChildren[0])!;
  return start.type === "identifier" ? { expression: node.text, root: start.text } : { expression: node.text };
}

/** An argument: an object written in place, by its properties, or another expression. */
function argumentOf(node: Node): CalledArgument {
  if (node.type !== "object") return written(node);
  const properties = node.namedChildren.flatMap((property) => {
    if (property!.type === "shorthand_property_identifier") return [{ key: property!.text, expression: property!.text, root: property!.text }];
    if (property!.type !== "pair") return [];
    return [{ key: property!.childForFieldName("key")!.text, ...written(property!.childForFieldName("value")!) }];
  });
  return { properties };
}

/** The names what a call gives back is bound to: the variable it is given to, or each one an object pattern destructures. */
function outputsOf(call: Node): string[] {
  const value = call.parent!.type === "await_expression" ? call.parent! : call;
  // A call is given to a variable as its value: the name of a declarator is no call.
  const declarator = value.parent!;
  if (declarator.type !== "variable_declarator") return [];
  const name = declarator.childForFieldName("name")!;
  if (name.type === "identifier") return [name.text];
  if (name.type !== "object_pattern") return [];
  return name.namedChildren.flatMap((property) => {
    if (property!.type === "shorthand_property_identifier_pattern") return [property!.text];
    const bound = property!.type === "pair_pattern" ? property!.childForFieldName("value")! : undefined;
    return bound?.type === "identifier" ? [bound.text] : [];
  });
}

/** The relay a call checks: `test.step("Relay from a to b", …)`; none for another call. */
function relayStep(call: Node): RelayStep | undefined {
  const callee = call.childForFieldName("function")!;
  if (callee.type !== "member_expression" || callee.text !== "test.step") return undefined;
  const title = call.childForFieldName("arguments")!.namedChildren[0];
  const relay = title?.type === "string" ? relayOf(title.text.slice(1, -1)) : undefined;
  return relay === undefined ? undefined : { kind: "relay", ...relay };
}

/**
 * What the code of a journey does, read without running it: each call of a function it imports by name, with its
 * arguments and the names what it gives back is bound to, and each step that checks a relay, in the order of the text.
 *
 * @remarks
 * Whether a function called is a block is left to the catalogue, which knows the blocks of each file.
 *
 * @param text - The text of the file of the journey.
 * @returns What it does; none for a text a syntax error keeps from being read.
 * @throws Error when the grammar cannot be loaded.
 */
export async function journeyCode(text: string): Promise<JourneyCode | undefined> {
  // The extension picks the TypeScript grammar, which always exists.
  const tree = (await parseSource("journey.ts", text))!;
  try {
    const root = tree.rootNode;
    if (root.hasError) return undefined;
    const imported = namedImports(root);
    const found: (ImportedCall | RelayStep)[] = [];
    const visit = (node: Node): void => {
      if (node.type === "call_expression") {
        const callee = node.childForFieldName("function")!;
        const called = callee.type === "identifier" ? imported.get(callee.text) : undefined;
        const relay = relayStep(node);
        if (called !== undefined) {
          const args = node.childForFieldName("arguments")!.namedChildren.map((argument) => argumentOf(argument!));
          found.push({ kind: "call", ...called, arguments: args, outputs: outputsOf(node) });
        } else if (relay !== undefined) found.push(relay);
      }
      for (const child of node.namedChildren) visit(child!);
    };
    visit(root);
    return found;
  } finally {
    tree.delete();
  }
}
