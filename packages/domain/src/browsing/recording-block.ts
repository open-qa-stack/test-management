import { BLOCK_ID_TAG } from "../blocks/block-id.ts";
import { BrowsingRefusedError } from "./browsing-errors.ts";
import type { RecordedStep } from "./shared-browser.ts";

/** The longest title a block made from a recording takes. */
export const MAX_BLOCK_TITLE = 120;

/** The name a locator gives its element, as a test writes it: its role's `{ name: "City" }`, else its label, placeholder, text or title. */
const LOCATOR_NAME = /getBy(?:Role\("[^"]*", \{ name: |Label\(|Placeholder\(|Text\(|Title\(|AltText\()"((?:[^"\\]|\\.)*)"/;

/** The words TypeScript keeps for itself, which name no function and no parameter. */
const RESERVED = new Set(
  "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with as implements interface let package private protected public static yield await".split(
    " ",
  ),
);

/** Whether words make a name of code: they start with a letter, and are not one word TypeScript keeps. */
const isName = (words: readonly string[]): boolean => words.length > 0 && /^[a-z]/.test(words[0]!) && !(words.length === 1 && RESERVED.has(words[0]!));

/** A block of the test repository, written from a recording: what a test calls, the file it goes in, and its text. */
export interface WrittenBlock {
  /** The name it is exported under, such as `requestAQuote`. */
  readonly name: string;
  /** The title of its step, its spaces as one. */
  readonly title: string;
  /** The name of its file, such as `request-a-quote.ts`. */
  readonly file: string;
  /** Its whole text. */
  readonly content: string;
}

/** The words of a text, in ASCII, its accents dropped: what a name of code is made of. */
function wordsOf(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "");
}

/** The words joined as a name of code: the first as it is, each next one with a capital. */
const camelCase = (words: readonly string[]): string => words.map((word, rank) => (rank === 0 ? word : word[0]!.toUpperCase() + word.slice(1))).join("");

/** The name of the value a step varies: that of its element, else the number of the step; one of its own among those taken. */
function parameterName(step: RecordedStep, taken: Set<string>): string {
  const words = wordsOf(JSON.parse(`"${LOCATOR_NAME.exec(step.locator ?? "")?.[1] ?? ""}"`) as string);
  const base = isName(words) ? camelCase(words) : `value${step.number}`;
  let name = base;
  for (let rank = 2; taken.has(name); rank += 1) name = `${base}${rank}`;
  taken.add(name);
  return name;
}

/** The line of a step that a block runs: the value of a step marked to vary is the one it is given. */
function lineOf(step: RecordedStep, parameter: string | undefined): string {
  if (parameter === undefined) return step.code;
  if (step.kind === "type") return `await page.keyboard.type(${parameter});`;
  return `await ${step.locator!}.${step.kind === "select" ? "selectOption" : "fill"}(${parameter});`;
}

/**
 * Writes a recording as a block of the test repository: an exported function of the blocks folder of its application,
 * whose body returns its step, `test.step`, and runs the lines of the steps in order.
 *
 * @remarks
 * Its name and the name of its file are made of the words of its title, their accents dropped. A step marked to vary
 * becomes a parameter, a `string` named after its element, else after its number; a secret is read from its variable,
 * as the line of its step already does. A step marked to vary that no locator acts on keeps its value: no line could
 * be given another. A step that checks what the page shows imports `expect` with `test`.
 *
 * @param steps - The steps of the recording.
 * @param title - The title of the block, as reports give its step.
 * @param importOf - The module its `test` and its `Page` come from, as its file, by its name, imports it.
 * @param id - Its identifier, the tag `@oqas-id` of its documentation comment.
 * @returns The block.
 * @throws {@link BrowsingRefusedError} saying what to do, for a recording without a step or with a step on the tab of
 * another application, and a title too long, without a word, that starts with a number, or of one word TypeScript keeps.
 */
export function recordingBlock(steps: readonly RecordedStep[], title: string, importOf: (file: string) => string, id: string): WrittenBlock {
  if (steps.length === 0) throw new BrowsingRefusedError("The recording has no step to make a block of: record the navigation again.");
  const crossed = steps.find((step) => step.application !== undefined);
  if (crossed !== undefined)
    throw new BrowsingRefusedError(
      `Step ${crossed.number} is done on the tab of ${crossed.application}, and a block is of one application: ask the agents from the recording for a test of the journey, which reuses or proposes a block of each.`,
    );
  const trimmed = title.trim().replace(/\s+/g, " ");
  const words = wordsOf(trimmed);
  if (trimmed.length > MAX_BLOCK_TITLE || !isName(words))
    throw new BrowsingRefusedError(
      `Give the block a title of at most ${MAX_BLOCK_TITLE} characters that starts with a word and says what it does, such as "Request a quote".`,
    );
  const taken = new Set(["page"]);
  const parameters = new Map(
    steps
      .filter((step) => step.mark?.kind === "varied" && (step.kind === "type" || step.locator !== undefined))
      .map((step) => [step.number, parameterName(step, taken)]),
  );
  const names = [...parameters.values()];
  const given = names.length === 0 ? "" : `, { ${names.join(", ")} }: { ${names.map((name) => `${name}: string`).join("; ")} }`;
  const name = camelCase(words);
  const file = `${words.join("-")}.ts`;
  const lines = steps.flatMap((step) => lineOf(step, parameters.get(step.number)).split("\n"));
  // A step that checks what the page shows calls `expect`, which comes with `test`.
  const imported = lines.some((line) => line.startsWith("await expect(")) ? "expect, test, type Page" : "test, type Page";
  const content = [
    `import { ${imported} } from ${JSON.stringify(importOf(file))};`,
    "",
    "/**",
    ` * ${trimmed.replace(/\*\//g, "* /")}, as a person recorded it in the browser of the console.`,
    " *",
    ` * @${BLOCK_ID_TAG} ${id}`,
    " */",
    `export function ${name}(page: Page${given}): Promise<void> {`,
    `  return test.step(${JSON.stringify(trimmed)}, async () => {`,
    ...lines.map((line) => `    ${line}`),
    "  });",
    "}",
    "",
  ].join("\n");
  return { name, title: trimmed, file, content };
}
