import { readdir, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { blockIdOf, type BlockFile, type BlockInput, type ExportedFunction, type ImportingFile, type JourneyCode } from "@open-qa-stack/domain";
import type { ConciseBody, FunctionLikeDeclaration, Node, ParameterDeclaration } from "typescript/unstable/ast";
import {
  isArrowFunction,
  isAwaitExpression,
  isBlock,
  isCallExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isNoSubstitutionTemplateLiteral,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isReturnStatement,
  isStringLiteral,
  isVariableDeclaration,
} from "typescript/unstable/ast/is";
import { API, SignatureKind, type Checker, type Symbol, type Type } from "typescript/unstable/sync";
import { journeyCode } from "./journey-code.ts";
import { moduleSyntax } from "./module-syntax.ts";

/** Where the test repository holds its blocks and its journeys, each folder relative to its root. */
export interface BlockLayout {
  /** The folder of the applications. */
  readonly appsDir: string;
  /** The folder of the blocks, inside that of each application. */
  readonly blocksDir: string;
  /** The folder of the journeys across applications. */
  readonly journeysDir: string;
}

/** The files the catalogue of the blocks is made from. */
export interface BlockSources {
  /** The files of the blocks folders, in the order of their paths. */
  readonly files: readonly BlockFile[];
  /** The files of tests and of journeys, with what they import. */
  readonly importers: readonly ImportingFile[];
  /** The files of journeys, each with what its code does; none for one a syntax error keeps from being read. */
  readonly journeys: readonly { readonly path: string; readonly code: JourneyCode | undefined }[];
  /** The files of tests of the applications, each with what its code does; none for one a syntax error keeps from being read. */
  readonly tests: readonly { readonly path: string; readonly code: JourneyCode | undefined }[];
}

/** A file of tests, by its name. */
const TEST_FILE = /\.(?:spec|test)\.[mc]?ts$/;
/** A file of TypeScript code that declares no types only. */
const CODE_FILE = /(?<!\.d)\.[mc]?ts$/;
/** The types of what a block acts with, which are not inputs: the page, its context, the client of an API, the test. */
const CONTEXT_TYPES = new Set(["Page", "BrowserContext", "Browser", "APIRequestContext", "TestInfo"]);
/** A promise, whose type is that of what it gives. */
const PROMISE = /^Promise<([\s\S]*)>$/;

/** The files under a folder a name keeps, each by its path relative to the root, in the order of their paths. */
async function filesUnder(root: string, folder: string, keeps: (name: string) => boolean): Promise<string[]> {
  const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries.toSorted((a, b) => a.name.localeCompare(b.name))) {
    const path = posix.join(folder, entry.name);
    if (entry.isDirectory() && entry.name !== "node_modules") found.push(...(await filesUnder(root, path, keeps)));
    else if (entry.isFile() && keeps(entry.name)) found.push(path);
  }
  return found;
}

/** What a text imports, as its declarations write it; `undefined` for a text a syntax error keeps from being read. */
async function importsOf(text: string): Promise<string[] | undefined> {
  const syntax = await moduleSyntax(text);
  return syntax.ok ? syntax.imports.flatMap(({ module }) => module ?? []) : undefined;
}

/** The text of a file of the repository. */
const textOf = (root: string, path: string) => readFile(join(root, path), "utf8");

/**
 * The files a catalogue of the blocks is made from: those of the blocks folder of each application, with the functions
 * they export as the compiler reads them, and the files of tests and of journeys, with what they import.
 *
 * @remarks
 * The compiler of TypeScript reads the blocks, with the configuration of the repository when it has one: it gives the
 * types of what a block takes and gives back, whether or not its code writes them. It is started only for a repository
 * that has blocks. A file of tests is read for its imports only.
 *
 * @param root - Absolute path of the test repository.
 * @param layout - Where it holds its applications, their blocks and its journeys.
 */
export async function blockSources(root: string, { appsDir, blocksDir, journeysDir }: BlockLayout): Promise<BlockSources> {
  const applications = (await readdir(join(root, appsDir), { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted((a, b) => a.localeCompare(b));
  const read: { path: string; application: string; imports: string[] | undefined }[] = [];
  for (const application of applications)
    for (const path of await filesUnder(root, posix.join(appsDir, application, blocksDir), (name) => CODE_FILE.test(name) && !TEST_FILE.test(name)))
      read.push({ path, application, imports: await importsOf(await textOf(root, path)) });
  const readable = read.filter(({ imports }) => imports !== undefined).map(({ path }) => path);
  const functions = readable.length === 0 ? new Map<string, ExportedFunction[]>() : exportedFunctions(root, readable);
  const files = read.map(({ path, application, imports }) =>
    imports === undefined
      ? { path, application, functions: [], imports: [], unreadable: true }
      : { path, application, functions: functions.get(path)!, imports },
  );
  const importers: ImportingFile[] = [];
  const journeys: BlockSources["journeys"][number][] = [];
  const tests: BlockSources["tests"][number][] = [];
  for (const [kind, folder] of [
    ["test", appsDir],
    ["journey", journeysDir],
  ] as const)
    for (const path of await filesUnder(root, folder, (name) => TEST_FILE.test(name))) {
      const text = await textOf(root, path);
      importers.push({ path, kind, imports: (await importsOf(text)) ?? [] });
      (kind === "journey" ? journeys : tests).push({ path, code: await journeyCode(text) });
    }
  return { files, importers, journeys, tests };
}

/**
 * The functions files export, as the compiler reads them, in one session of the compiler.
 *
 * @param root - Absolute path of the test repository.
 * @param paths - The files, relative to the root, none with a syntax error.
 * @returns The functions of each file, by its path.
 */
function exportedFunctions(root: string, paths: readonly string[]): Map<string, ExportedFunction[]> {
  const api = new API({ cwd: root });
  try {
    const absolute = paths.map((path) => join(root, path));
    const snapshot = api.updateSnapshot({ openFiles: absolute });
    return new Map(
      paths.map((path, index) => {
        const { program, checker } = snapshot.getDefaultProjectForFile(absolute[index]!)!;
        const module = checker.getSymbolAtLocation(program.getSourceFile(absolute[index]!)!);
        const exported = module === undefined ? [] : checker.getExportsOfModule(module);
        return [path, exported.flatMap((symbol) => exportedFunction(checker, symbol) ?? [])];
      }),
    );
  } finally {
    api.close();
  }
}

/** The function an exported symbol declares, as a block would be; `undefined` for another export. */
function exportedFunction(checker: Checker, symbol: Symbol): ExportedFunction | undefined {
  const declared = symbol.valueDeclaration?.resolve();
  const declaration = functionOf(declared);
  if (declaration === undefined) return undefined;
  const [signature] = checker.getSignaturesOfType(checker.getTypeOfSymbol(symbol)!, SignatureKind.Call);
  const parameters = signature!.getParameters().map((parameter, index) => ({
    symbol: parameter,
    type: checker.getTypeOfSymbol(parameter)!,
    declaration: declaration.parameters[index]!,
  }));
  const inputs = parameters.flatMap(({ symbol: parameter, type, declaration: declared }, place) => inputsOf(checker, type, parameter.name, declared, place));
  const returned = checker.typeToString(checker.getReturnTypeOfSignature(signature!)!);
  const output = PROMISE.exec(returned)?.[1] ?? returned;
  const step = returnedStep(declaration.body);
  const steps = innerSteps(step?.body);
  const description = checker.getDocumentationCommentOfSymbol(symbol);
  const id = blockIdOf(checker.getJsDocTagsOfSymbol(symbol));
  // What a test writes to call it: each parameter as declared, the page first, with its type as the compiler infers it.
  const written = parameters.map(({ type, declaration: declared }) => `${declared.name.getText()}: ${checker.typeToString(type)}`);
  return {
    name: symbol.name,
    ...(id === undefined ? {} : { id }),
    ...(step === undefined ? {} : { title: step.title }),
    signature: `(${written.join(", ")}) => ${returned}`,
    inputs,
    ...(output === "void" ? {} : { output }),
    ...(description === "" ? {} : { description }),
    ...(steps.length === 0 ? {} : { steps }),
    code: statementOf(declared!).getText(),
  };
}

/** The statement that declares a function: itself, or that of the variable it is given to. */
function statementOf(node: Node): Node {
  return isVariableDeclaration(node) ? node.parent.parent : node;
}

/** The function a declaration gives: a function declared, or one a variable is given. */
function functionOf(node: Node | undefined): FunctionLikeDeclaration | undefined {
  if (node !== undefined && isFunctionDeclaration(node)) return node;
  const initializer = node !== undefined && isVariableDeclaration(node) ? node.initializer : undefined;
  return initializer !== undefined && (isArrowFunction(initializer) || isFunctionExpression(initializer)) ? initializer : undefined;
}

/** The inputs a parameter at a place gives: none for what a block acts with, each property it destructures, or itself. */
function inputsOf(checker: Checker, type: Type, name: string, parameter: ParameterDeclaration, place: number): BlockInput[] {
  const written = checker.typeToString(type);
  if (CONTEXT_TYPES.has(written)) return [];
  if (!isObjectBindingPattern(parameter.name)) return [{ name, type: written, parameter: place }];
  return parameter.name.elements.map((element) => {
    const property = (element.propertyName ?? element.name)!.getText();
    const declared = checker.getPropertyOfType(type, property);
    return {
      name: property,
      type: declared === undefined ? written : checker.typeToString(checker.getTypeOfSymbol(declared)!),
      parameter: place,
      destructured: true as const,
    };
  });
}

/** A step a block calls: `test.step("…", body)`, with a written title. */
interface CalledStep {
  readonly title: string;
  /** What it runs, the function given after its title; none when the call gives none. */
  readonly body: Node | undefined;
}

/** The step a body returns last; `undefined` for a body that returns none. */
function returnedStep(body: ConciseBody | undefined): CalledStep | undefined {
  if (body === undefined) return undefined;
  if (!isBlock(body)) return stepCalled(body);
  const last = body.statements.at(-1);
  return last !== undefined && isReturnStatement(last) && last.expression !== undefined ? stepCalled(last.expression) : undefined;
}

/** The step a node calls, awaited or not: `test.step("…", …)`; `undefined` for another node, or a title not written as a text. */
function stepCalled(node: Node): CalledStep | undefined {
  const call = isAwaitExpression(node) ? node.expression : node;
  if (!isCallExpression(call) || !isPropertyAccessExpression(call.expression)) return undefined;
  const { expression: object, name } = call.expression;
  if (!isIdentifier(object) || object.text !== "test" || name.getText() !== "step") return undefined;
  const [title, body] = call.arguments;
  return title !== undefined && (isStringLiteral(title) || isNoSubstitutionTemplateLiteral(title)) ? { title: title.text, body } : undefined;
}

/** The titles of the steps a node calls, in the order of the code, without those these steps call in turn. */
function innerSteps(node: Node | undefined): string[] {
  const titles: string[] = [];
  node?.forEachChild((child) => {
    const step = stepCalled(child);
    titles.push(...(step === undefined ? innerSteps(child) : [step.title]));
    return undefined;
  });
  return titles;
}
