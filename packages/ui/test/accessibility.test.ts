import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, it } from "vitest";
import { chromium, type Browser } from "playwright-core";
import { STORIES } from "./stories.tsx";

/** The sheet of the design system, its imports set in their place, as a browser reads it. */
function stylesOf(file: URL): string {
  return readFileSync(file, "utf8").replace(/@import "([^"]+)";/g, (_, path: string) => stylesOf(new URL(path, file)));
}

const STYLES = stylesOf(new URL("../src/styles.css", import.meta.url));
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

/**
 * The rules of axe that judge a whole page rather than a component: a story is a part of a page, with no landmark
 * nor first heading of its own.
 */
const PAGE_RULES = ["region", "landmark-one-main", "page-has-heading-one", "heading-order"];

/** What axe finds wrong in a page. */
interface Violation {
  readonly id: string;
  readonly help: string;
  readonly nodes: readonly { readonly html: string }[];
}

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser.close();
});

describe("the accessibility of the design system", () => {
  it("finds no violation of the rules of axe, contrasts included, in any story", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const found: string[] = [];
    for (const { name, html } of STORIES) {
      await page.setContent(`<!doctype html><html lang="fr"><head><title>${name}</title><style>${STYLES}</style></head><body>${html}</body></html>`);
      await page.addScriptTag({ content: AXE });
      const violations = await page.evaluate(async (disabled) => {
        const axe = (window as unknown as { axe: { run: (context: Document, options: object) => Promise<{ violations: Violation[] }> } }).axe;
        const result = await axe.run(document, { rules: Object.fromEntries(disabled.map((rule) => [rule, { enabled: false }])) });
        return result.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.map(({ html: node }) => ({ html: node })) }));
      }, PAGE_RULES);
      for (const { id, help, nodes } of violations) found.push(`${name}: ${id} (${help}) on ${nodes.map(({ html: node }) => node).join(", ")}`);
    }
    await page.close();
    assert.deepEqual(found, []);
  });
});
