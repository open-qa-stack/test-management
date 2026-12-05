import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { BrowsingRefusedError, MAX_BLOCK_TITLE, recordingBlock, type RecordedStep } from "../src/index.ts";

const PAGE = { url: "http://localhost:3000/quotes", title: "Quotes" };
const AT = "2026-12-05T03:00:00.000Z";
const CITY = 'page.getByLabel("City", { exact: true })';
const KIND = 'page.getByRole("combobox", { name: "Kind of \\"cover\\"", exact: true })';
const ID = "6f1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";

/** A step of the recording, at its number. */
const step = (number: number, rest: Omit<RecordedStep, "number" | "at" | "page">): RecordedStep => ({ number, at: AT, page: PAGE, ...rest });

const STEPS: RecordedStep[] = [
  step(1, { kind: "open", value: "/quotes", code: 'await page.goto("/quotes");' }),
  step(2, { kind: "fill", locator: CITY, value: "Lyon", code: `await ${CITY}.fill("Lyon");`, mark: { kind: "varied" } }),
  step(3, { kind: "select", locator: KIND, value: "car", code: `await ${KIND}.selectOption("car");`, mark: { kind: "varied" } }),
  step(4, { kind: "type", value: "abc", code: 'await page.keyboard.type("abc");', mark: { kind: "varied" } }),
  step(5, { kind: "fill", locator: CITY, value: "Paris", code: `await ${CITY}.fill("Paris");`, mark: { kind: "varied" } }),
  step(6, { kind: "fill", value: "x", code: "// No locator tells the element apart.\nawait page.mouse.click(0, 0);", mark: { kind: "varied" } }),
  step(7, {
    kind: "fill",
    locator: 'page.getByLabel("Password")',
    code: 'await page.getByLabel("Password").fill(process.env.SHOP_PASSWORD!);',
    mark: { kind: "secret", variable: "SHOP_PASSWORD" },
  }),
  step(8, {
    kind: "click",
    locator: 'page.getByRole("button", { name: "Ask", exact: true })',
    code: 'await page.getByRole("button", { name: "Ask", exact: true }).click();',
  }),
];

describe("a block written from a recording", () => {
  it("is a function named after its title, whose step runs the lines of the recording, each value to vary a parameter named after its element", () => {
    const block = recordingBlock(STEPS, "  Demander un  devis */ ", (file) => `../../shared/fixtures.ts#${file}`, ID);
    assert.equal(block.name, "demanderUnDevis");
    assert.equal(block.file, "demander-un-devis.ts");
    assert.equal(block.title, "Demander un devis */");
    assert.equal(
      block.content,
      `import { test, type Page } from "../../shared/fixtures.ts#demander-un-devis.ts";

/**
 * Demander un devis * /, as a person recorded it in the browser of the console.
 *
 * @oqas-id ${ID}
 */
export function demanderUnDevis(page: Page, { city, kindOfCover, value4, city2 }: { city: string; kindOfCover: string; value4: string; city2: string }): Promise<void> {
  return test.step("Demander un devis */", async () => {
    await page.goto("/quotes");
    await ${CITY}.fill(city);
    await ${KIND}.selectOption(kindOfCover);
    await page.keyboard.type(value4);
    await ${CITY}.fill(city2);
    // No locator tells the element apart.
    await page.mouse.click(0, 0);
    await page.getByLabel("Password").fill(process.env.SHOP_PASSWORD!);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
  });
}
`,
    );
  });

  it("takes no parameter when no value varies, and names a value after its step when its element gives no name of code", () => {
    assert.match(
      recordingBlock(STEPS.slice(0, 1), "Open the quotes", () => "@playwright/test", ID).content,
      /export function openTheQuotes\(page: Page\): Promise<void> \{/,
    );
    const checked = step(2, { kind: "click", code: 'await expect(page.getByText("Quote sent")).toBeVisible();' });
    assert.match(
      recordingBlock([STEPS[0]!, checked], "Send a quote", () => "m", ID).content,
      /^import \{ expect, test, type Page \} from "m";\n[^]*\n {4}await expect\(page\.getByText\("Quote sent"\)\)\.toBeVisible\(\);\n/,
    );
    const nameless = 'page.getByRole("textbox", { name: "2 Delete", exact: true })';
    const reserved = 'page.locator("#x").getByLabel("delete")';
    const block = recordingBlock(
      [
        step(1, { kind: "fill", locator: nameless, value: "a", code: "", mark: { kind: "varied" } }),
        step(2, { kind: "fill", locator: reserved, value: "b", code: "", mark: { kind: "varied" } }),
        step(3, { kind: "fill", locator: 'page.locator("#y")', value: "c", code: "", mark: { kind: "varied" } }),
      ],
      "Été 2026",
      () => "@playwright/test",
      ID,
    );
    assert.equal(block.name, "ete2026");
    assert.match(block.content, /\{ value1, value2, value3 \}: \{ value1: string; value2: string; value3: string \}/);
  });

  it("is refused for a recording without a step or with a step on the tab of another application, and a title too long, without a word, that starts with a number, or of one word TypeScript keeps", () => {
    assert.throws(
      () => recordingBlock([], "Open", () => "m", ID),
      (error) => error instanceof BrowsingRefusedError && /no step to make a block of/.test(error.message),
    );
    assert.throws(
      () => recordingBlock([STEPS[0]!, { ...STEPS[1]!, application: "desk" }], "Open", () => "m", ID),
      /Step 2 is done on the tab of desk, and a block is of one application: ask the agents from the recording for a test of the journey/,
    );
    for (const title of ["", " — ", "2 quotes", "delete", "x".repeat(MAX_BLOCK_TITLE + 1)])
      assert.throws(() => recordingBlock(STEPS, title, () => "m", ID), /Give the block a title of at most 120 characters that starts with a word/, title);
  });
});
