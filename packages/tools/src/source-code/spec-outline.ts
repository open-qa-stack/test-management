import type { Node } from "@vscode/tree-sitter-wasm";

/** The methods of a page or a locator that locate an element by what the user perceives. */
const LOCATOR_METHODS = new Set(["getByRole", "getByText", "getByLabel", "getByPlaceholder", "getByTestId", "getByTitle", "getByAltText"]);
/** The methods of a page, of its keyboard or mouse, or of a locator that act on the page. */
const ACTION_METHODS = new Set([
  "goto",
  "reload",
  "goBack",
  "goForward",
  "click",
  "dblclick",
  "tap",
  "hover",
  "focus",
  "dragTo",
  "fill",
  "clear",
  "type",
  "pressSequentially",
  "press",
  "check",
  "uncheck",
  "setChecked",
  "selectOption",
  "setInputFiles",
]);
/** The methods of a request context that send a request. */
const REQUEST_METHODS = new Set(["fetch", "get", "head", "post", "put", "patch", "delete"]);
/** The request context a test of the screens opens on the API of an application, named after it, such as `deskApi`. */
const API_CONTEXT = /^[a-z][A-Za-z0-9]*Api$/;
/** The methods of a locator that type or choose a value. */
const TYPING_METHODS = new Set(["fill", "type", "pressSequentially", "selectOption"]);

/** A locator a test uses, by role, text, label, placeholder, test id, title or alternative text. */
export interface SpecLocator {
  /** The call as the test writes it, from the name of the method, such as `getByRole("button", { name: "Save" })`. */
  readonly code: string;
  /** The role, for a locator by role. */
  readonly role?: string;
  /** The accessible name, the text, the label, the placeholder or the test id it looks for, when it is a string. */
  readonly text?: string;
}

/** A value a test types or chooses, written as a string. */
export interface SpecTyped {
  /** Its line, from 1. */
  readonly line: number;
  /** The value. */
  readonly text: string;
}

/** A `test.step` of a test. */
export interface SpecStep {
  /** Its title, when it is a string. */
  readonly title?: string;
  /** Where its call starts in the text. */
  readonly start: number;
  /** Where its call ends in the text. */
  readonly end: number;
}

/** An `expect` statement of a test. */
export interface SpecAssertion {
  /** The statement as the test writes it. */
  readonly code: string;
  /** Its line, from 1. */
  readonly line: number;
  /** Where it starts in the text. */
  readonly start: number;
  /** The texts the locators of its subject look for. */
  readonly located: readonly string[];
  /** Every string of its subject, the first argument of `expect`, such as the name of a locator; its message is left out. */
  readonly subject: readonly string[];
  /** Whether its subject chains `.or(…)`: it then holds when either element does. */
  readonly alternative: boolean;
  /** Every string its matcher is given, such as the text of `toContainText`. */
  readonly expected: readonly string[];
  /** The name of its matcher, such as `toBeVisible`. */
  readonly matcher: string;
  /** Whether it asserts that something is not so: `.not`, `toBeHidden` or `toHaveCount(0)`, one cancelling the other. */
  readonly negative: boolean;
}

/**
 * What a Playwright test holds, read once from its syntax tree: its tests, its steps, its locators, its
 * assertions, its actions and the values it types.
 *
 * @remarks
 * Only what is written as a string literal is read: a name, a text or a role given as a regular
 * expression, a variable or a template with substitutions is left out, for nothing can vouch for it. A
 * string is read without the escapes of its characters.
 */
export class SpecOutline {
  /** How many `test(…)` calls it holds. */
  public readonly tests: number;
  /** Its steps that no other step holds, in the order of the text. */
  public readonly steps: readonly SpecStep[];
  /** Its steps that another step holds, such as the one that checks a relay, in the order of the text. */
  public readonly innerSteps: readonly SpecStep[];
  /** The locators, in the order of the text. */
  public readonly locators: readonly SpecLocator[];
  /** The `expect` statements, in the order of the text. */
  public readonly assertions: readonly SpecAssertion[];
  /** The values given as a string to `fill`, `type`, `pressSequentially` or `selectOption`, in the order of the text. */
  public readonly typed: readonly SpecTyped[];
  /**
   * Where each call that acts on the application starts in the text, in its order: a method that navigates,
   * clicks, types, presses, checks, chooses, hovers, drags or gives files, a call of the client of the API
   * (`request`), a request sent with the request context of an API (`deskApi.post`), or a function other than `expect`
   * given the page, that client or a fixture the test takes, such as a block that signs in to another application.
   */
  public readonly actions: readonly number[];

  /** @param root - The root of the syntax tree of the test, which the outline reads whole and does not keep. */
  public constructor(root: Node) {
    const calls = root.descendantsOfType("call_expression").map((call) => call!);
    this.tests = calls.filter((call) => isIdentifier(call.childForFieldName("function")!, "test")).length;
    const steps = calls.filter(isStep);
    const held = (step: Node) => steps.some((other) => other !== step && other.startIndex <= step.startIndex && step.endIndex <= other.endIndex);
    const read = (step: Node): SpecStep => {
      const title = stringValue(step.childForFieldName("arguments")!.namedChildren[0]);
      return { ...(title === undefined ? {} : { title }), start: step.startIndex, end: step.endIndex };
    };
    this.steps = steps.filter((step) => !held(step)).map(read);
    this.innerSteps = steps.filter(held).map(read);
    this.locators = calls.flatMap((call) => locatorOf(call));
    this.assertions = root.descendantsOfType("expression_statement").flatMap((statement) => assertionOf(statement!));
    this.typed = calls.flatMap((call) => typedBy(call));
    const fixtures = [...ACTING_FIXTURES, ...takenFixtures(calls.find((call) => isIdentifier(call.childForFieldName("function")!, "test")))];
    this.actions = calls.filter((call) => acts(call, fixtures)).map((call) => call.startIndex);
  }
}

/** The name of the method a call calls on an object, such as `click` in `button.click()`. */
function methodOf(call: Node): Node | undefined {
  const callee = call.childForFieldName("function")!;
  return callee.type === "member_expression" ? callee.childForFieldName("property")! : undefined;
}

/** Whether a node is the identifier of a name. */
function isIdentifier(node: Node, name: string): boolean {
  return node.type === "identifier" && node.text === name;
}

/** Whether a call is `test.step(…)`. */
function isStep(call: Node): boolean {
  const callee = call.childForFieldName("function")!;
  return (
    callee.type === "member_expression" && isIdentifier(callee.childForFieldName("object")!, "test") && callee.childForFieldName("property")!.text === "step"
  );
}

/** The locator a call is, if it is one whose first argument is a string. */
function locatorOf(call: Node): SpecLocator[] {
  const method = methodOf(call);
  if (method === undefined || !LOCATOR_METHODS.has(method.text)) return [];
  const args = call.childForFieldName("arguments")!;
  const [first, options] = args.namedChildren;
  const value = stringValue(first);
  if (value === undefined) return [];
  const code = `${method.text}${args.text}`;
  if (method.text !== "getByRole") return [{ code, text: value }];
  const name =
    options?.type === "object" ? options.namedChildren.find((pair) => pair!.type === "pair" && pair!.childForFieldName("key")!.text === "name") : undefined;
  const text = stringValue(name?.childForFieldName("value"));
  return [{ code, role: value, ...(text === undefined ? {} : { text }) }];
}

/** The fixtures of a test that act on the application: its page, and its client of the API. */
const ACTING_FIXTURES = ["page", "request"];

/**
 * The fixtures a test takes, `async ({ page, customerSelfService }) =>`: a fixture of an application, such as the one of
 * another application of a journey, is given to the blocks that act on it.
 */
function takenFixtures(test: Node | undefined): string[] {
  const callback = test?.childForFieldName("arguments")!.namedChildren.findLast((argument) => argument!.type === "arrow_function");
  const taken = callback?.childForFieldName("parameters")?.namedChildren[0];
  if (taken === undefined || taken === null) return [];
  const shorthand = taken.descendantsOfType("shorthand_property_identifier_pattern").map((name) => name!.text);
  const renamed = taken.descendantsOfType("pair_pattern").map((pair) => pair!.childForFieldName("value")!.text);
  return [...shorthand, ...renamed];
}

/** The name a value is read from, `customerSelfService` in `customerSelfService.page`. */
function rootOf(node: Node): Node {
  return node.type === "member_expression" ? rootOf(node.childForFieldName("object")!) : node;
}

/** The nodes that name a value: a name, and a name an object gives as its own key, `{ page }`. */
const NAMES = new Set(["identifier", "shorthand_property_identifier"]);

/** The values an argument gives: itself, or each value of an object, `{ page, books: ledger.page }`. */
function givenBy(argument: Node): Node[] {
  if (argument.type !== "object") return [argument];
  return argument.namedChildren.flatMap((entry) =>
    entry!.type === "shorthand_property_identifier" ? [entry!] : entry!.type === "pair" ? [entry!.childForFieldName("value")!] : [],
  );
}

/**
 * Whether a call acts on the application: one of the action methods, a call of the client of the API or a request
 * sent with the context of one, or a function a fixture that acts, or one of its members, is given to, neither a step
 * nor an assertion.
 */
function acts(call: Node, fixtures: readonly string[]): boolean {
  const method = methodOf(call);
  if (method !== undefined && ACTION_METHODS.has(method.text)) return true;
  const callee = call.childForFieldName("function")!;
  if (callee.type === "member_expression" && isIdentifier(callee.childForFieldName("object")!, "request")) return true;
  const object = callee.type === "member_expression" ? callee.childForFieldName("object")! : undefined;
  if (object?.type === "identifier" && API_CONTEXT.test(object.text) && REQUEST_METHODS.has(method!.text)) return true;
  return (
    !isStep(call) &&
    !isExpect(callee) &&
    call
      .childForFieldName("arguments")!
      .namedChildren.flatMap((argument) => givenBy(argument!))
      .map(rootOf)
      .some((root) => NAMES.has(root.type) && fixtures.includes(root.text))
  );
}

/** Whether the function a call calls is `expect`, or one of its members such as `expect.soft`. */
function isExpect(callee: Node): boolean {
  return isIdentifier(callee, "expect") || (callee.type === "member_expression" && isIdentifier(callee.childForFieldName("object")!, "expect"));
}

/** The value a call types, if it is one of the typing methods and its first argument is a string. */
function typedBy(call: Node): SpecTyped[] {
  const method = methodOf(call);
  if (method === undefined || !TYPING_METHODS.has(method.text)) return [];
  const text = stringValue(call.childForFieldName("arguments")!.namedChildren[0]);
  return text === undefined ? [] : [{ line: call.startPosition.row + 1, text }];
}

/** The assertion a statement is, if it is an `expect` statement, awaited or not, that ends with a matcher. */
function assertionOf(statement: Node): SpecAssertion[] {
  const expression = statement.namedChildren[0]!;
  const chain = expression.type === "await_expression" ? expression.namedChildren[0]! : expression;
  const subject = chain.type === "call_expression" ? expectCall(chain.childForFieldName("function")!) : undefined;
  const matcher = chain.type === "call_expression" ? methodOf(chain) : undefined;
  if (subject === undefined || matcher === undefined) return [];
  const target = subject.childForFieldName("arguments")!.namedChildren[0];
  const matcherArgs = chain.childForFieldName("arguments")!;
  const calls = target?.descendantsOfType("call_expression").map((call) => call!) ?? [];
  const located = calls.flatMap((call) => locatorOf(call).flatMap((locator) => (locator.text === undefined ? [] : [locator.text])));
  const first = matcherArgs.namedChildren[0];
  const hidden = matcher.text === "toBeHidden" || (matcher.text === "toHaveCount" && first?.type === "number" && Number(first.text) === 0);
  return [
    {
      code: statement.text,
      line: statement.startPosition.row + 1,
      start: statement.startIndex,
      located,
      subject: target ? strings(target) : [],
      alternative: calls.some((call) => methodOf(call)?.text === "or"),
      expected: strings(matcherArgs),
      matcher: matcher.text,
      negative: negated(chain.childForFieldName("function")!) !== hidden,
    },
  ];
}

/** The call of `expect` or `expect.soft` a chain of calls and members starts with, if it starts with one. */
function expectCall(node: Node): Node | undefined {
  if (node.type === "member_expression") return expectCall(node.childForFieldName("object")!);
  if (node.type !== "call_expression") return undefined;
  const callee = node.childForFieldName("function")!;
  if (isIdentifier(callee, "expect") || (callee.type === "member_expression" && isIdentifier(callee.childForFieldName("object")!, "expect"))) return node;
  return expectCall(callee);
}

/** Whether a chain of members, up to its call of `expect`, holds `.not`. */
function negated(node: Node): boolean {
  if (node.type !== "member_expression") return false;
  return node.childForFieldName("property")!.text === "not" || negated(node.childForFieldName("object")!);
}

/** The value of every string under a node, in the order of the text. */
function strings(node: Node): string[] {
  return node.descendantsOfType(["string", "template_string"]).flatMap((string) => {
    const value = stringValue(string);
    return value === undefined ? [] : [value];
  });
}

/** The value of a string literal or of a template without substitution; `undefined` for any other expression, or none. */
function stringValue(node: Node | null | undefined): string | undefined {
  if (node?.type !== "string" && (node?.type !== "template_string" || node.namedChildren.some((child) => child!.type === "template_substitution")))
    return undefined;
  return node.text.slice(1, -1).replace(/\\(.)/g, "$1");
}
