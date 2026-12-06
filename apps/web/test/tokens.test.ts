import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright-core";

const APP = new URL("../", import.meta.url);
/** The tokens of the design system the console draws with: its primitives, then the semantic names the console reads. */
const PRIMITIVES = new URL("../../../packages/ui/src/foundations/tokens/primitives.css", import.meta.url);
const SEMANTIC = new URL("../../../packages/ui/src/foundations/tokens/semantic.css", import.meta.url);
/** A file of the console the scan of the colours leaves out: the tokens, were the console to hold its own again. */
const TOKENS = "src/tokens.css";

/** The reference tokens of the design, by name, with their values: its colours, then its geometry — the scale of its spacing, its radii, its type — as a phone needs it. */
const REFERENCE_TOKENS = {
  "--sheet": "#f5f4f1",
  "--surface": "#fff",
  "--line": "#e6e3dc",
  "--line-soft": "#efede8",
  "--text": "#1b1a17",
  "--text-2": "#47443d",
  "--text-3": "#6b675e",
  "--primary": "#2458d6",
  "--primary-soft": "#eef2fb",
  "--primary-line": "#c9d6f5",
  "--ok": "#15803d",
  "--ok-soft": "#ecfdf3",
  "--ko": "#c0262d",
  "--ko-soft": "#fef2f2",
  "--warn": "#8a5a12",
  "--warn-soft": "#fdf0dc",
  "--ai": "#6d28d9",
  "--ai-soft": "#f1ecfd",
  "--neutral": "#5f5b52",
  "--neutral-soft": "#efede8",
  "--brand-navy": "#16357f",
  "--brand-violet": "#5b3fd6",
  "--brand-teal": "#0f766e",
  "--brand-amber": "#a85a08",
  "--on-brand": "#fff",
  "--space-1": "4px",
  "--space-2": "8px",
  "--space-3": "12px",
  "--space-4": "16px",
  "--space-6": "24px",
  "--space-8": "32px",
  "--space-12": "48px",
  "--gap-line": "var(--space-1)",
  "--gap-row": "var(--space-2)",
  "--gap-turn": "var(--space-4)",
  "--gap-pass": "var(--space-8)",
  "--gutter": "var(--space-4)",
  "--pad": "var(--space-4)",
  "--inset": "calc(var(--pad) - var(--hairline))",
  "--inset-panel": "calc(var(--space-2) - var(--hairline))",
  "--tap": "44px",
  "--control": "44px",
  "--row": "48px",
  "--bar": "56px",
  "--picture": "32px",
  "--picture-sm": "20px",
  "--row-line": "calc(var(--row) - 2 * var(--hairline))",
  "--keyline": "calc(var(--picture) + var(--space-3))",
  "--sidebar": "248px",
  "--column": "848px",
  "--column-narrow": "760px",
  "--drawer": "clamp(420px, 38vw, 560px)",
  "--measure": "64ch",
  "--measure-wide": "96ch",
  "--radius-inner": "4px",
  "--radius-control": "8px",
  "--radius-card": "12px",
  "--radius-panel": "16px",
  "--radius-pill": "999px",
  "--type-caption": "11px",
  "--type-small": "12.5px",
  "--type-body": "13.5px",
  "--type-reading": "15px",
  "--type-field": "16px",
  "--type-heading": "18px",
  "--type-title": "24px",
  "--type-display": "26px",
  "--leading-caption": "16px",
  "--leading-small": "16px",
  "--leading-body": "20px",
  "--leading-reading": "24px",
  "--leading-heading": "24px",
  "--leading-title": "30px",
  "--leading-display": "32px",
  "--weight-regular": "400",
  "--weight-medium": "500",
  "--weight-strong": "600",
  "--hairline": "1px",
  "--stroke": "2px",
};

/** The colours of the design beyond the reference tokens: hover states, faint backgrounds, borders, the lights of the mark, rings and shadows. */
const SECONDARY_COLOURS = [
  "#1a44ad",
  "#fafaf8",
  "#eeece6",
  "#d8d4cb",
  "#f3dfb8",
  "#dfe6f7",
  "#fff5f5",
  "#f4f7fe",
  "#7c5cf2",
  "#1fc7b6",
  "#22a8f0",
  "rgba(36, 88, 214, 0.35)",
  "rgba(22, 53, 127, 0.06)",
  "rgba(22, 53, 127, 0.12)",
];

const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/gi;
const CSS_WIDE_KEYWORDS = new Set(["inherit", "initial", "unset", "revert", "revert-layer", "currentcolor", "transparent"]);
const SCANNED = /\.(?:css|html|svg|[cm]?[jt]sx?)$/;
/** Top-level folders left out: dependencies, build output, and the tests, whose fixtures hold colours on purpose. */
const SKIPPED = new Set(["node_modules", "dist", "test"]);
const ATTRIBUTE_VALUE = /=\s*(?:"([^"]*)"|'([^']*)')/g;
const STYLE_ELEMENT = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const STRING_LITERAL = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;

function read(path: string, root: URL = APP): string {
  return readFileSync(new URL(path, root), "utf8");
}

function declarations(css: string): [property: string, value: string][] {
  return [...css.matchAll(/(--[\w-]+|[a-z-]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map((m) => [m[1]!, m[2]!.trim()]);
}

/** The declarations of the first block `:root` of a sheet. */
function rootOf(sheet: URL): Map<string, string> {
  const root = /:root\s*\{([^}]*)\}/.exec(readFileSync(sheet, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
  assert.ok(root, `${sheet.pathname} declares :root`);
  return new Map(declarations(root[1]!));
}

/** The semantic tokens at the root, each that reads a primitive alone given the value of that primitive. */
function rootDeclarations(): Map<string, string> {
  const primitives = rootOf(PRIMITIVES);
  return new Map([...rootOf(SEMANTIC)].map(([name, value]) => [name, primitives.get(/^var\((--[\w-]+)\)$/.exec(value)?.[1] ?? "") ?? value]));
}

function literalColours(text: string): string[] {
  return [...text.matchAll(COLOUR_LITERAL)].map((m) => m[0]);
}

function captured(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((m) => m.slice(1).find((group) => group !== undefined) ?? "");
}

/** The values of a file where a colour could be written: CSS declarations, markup attributes, string literals. */
function values(file: string, text: string): string[] {
  if (file.endsWith(".css")) return declarations(text).map(([, value]) => value);
  if (/\.(?:html|svg)$/.test(file)) {
    return [...captured(text, ATTRIBUTE_VALUE), ...captured(text, STYLE_ELEMENT).flatMap((css) => declarations(css).map(([, value]) => value))];
  }
  return captured(text, STRING_LITERAL);
}

async function namedColours(file: string, text: string): Promise<string[]> {
  const words = values(file, text)
    .flatMap((value) => value.match(/[a-z][a-z-]*/gi) ?? [])
    .filter((word) => !CSS_WIDE_KEYWORDS.has(word.toLowerCase()));
  assert.ok(browser, "the browser is started");
  const page = await browser.newPage();
  try {
    return await page.evaluate((all) => all.filter((word) => CSS.supports("color", word)), words);
  } finally {
    await page.close();
  }
}

function sources(root: URL = APP, folder = ""): string[] {
  return readdirSync(new URL(folder, root), { withFileTypes: true })
    .flatMap((entry) => {
      const path = `${folder}${entry.name}`;
      if (entry.isDirectory()) return folder === "" && SKIPPED.has(entry.name) ? [] : sources(root, `${path}/`);
      return SCANNED.test(path) && path !== TOKENS ? [path] : [];
    })
    .sort();
}

let browser: Browser | undefined;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

describe("criterion 3 — the design tokens are CSS custom properties, and the only place a colour is written", () => {
  it("declares at the root every reference token, with its value", () => {
    const root = rootDeclarations();
    assert.deepEqual(Object.fromEntries(Object.keys(REFERENCE_TOKENS).map((name) => [name, root.get(name)])), REFERENCE_TOKENS);
  });

  it("declares a token for each secondary colour of the design", () => {
    const values = new Set(rootDeclarations().values());
    assert.deepEqual(
      SECONDARY_COLOURS.filter((colour) => !values.has(colour)),
      [],
    );
  });

  it("declares only custom properties at the root", () => {
    assert.deepEqual(
      [...rootDeclarations().keys()].filter((name) => !name.startsWith("--")),
      [],
    );
  });

  it("writes no colour literal outside the tokens file", () => {
    assert.deepEqual(
      sources().flatMap((file) => literalColours(read(file)).map((colour) => `${file}: ${colour}`)),
      [],
    );
  });

  it("writes no named colour outside the tokens file", async () => {
    assert.deepEqual(
      (await Promise.all(sources().map(async (file) => (await namedColours(file, read(file))).map((colour) => `${file}: ${colour}`)))).flat(),
      [],
    );
  });

  it("finds a colour written as a literal or by its name in a style sheet", async () => {
    const sheet = "a { color: #abc; background: rgb(1 2 3); border: 1px solid RebeccaPurple; outline: 2px solid currentColor } b { color: red }";
    assert.deepEqual(literalColours(sheet), ["#abc", "rgb("]);
    assert.deepEqual(await namedColours("a.css", sheet), ["RebeccaPurple", "red"]);
  });

  it("finds a named colour in a string literal of a component", async () => {
    const component = `export const Note = () => <p className="note" style={{ color: "white", background: 'Navy' }} title={\`plain\`} />;`;
    assert.deepEqual(await namedColours("note.tsx", component), ["white", "Navy"]);
  });

  it("finds a named colour in an attribute or a style element of a page", async () => {
    const page = '<meta name="theme-color" content="white" /><style>p { color: red }</style><p style=\'border-color: teal\'>red</p>';
    assert.deepEqual(await namedColours("index.html", page), ["white", "teal", "red"]);
  });

  it("finds a colour written as a literal or by its name in a drawing", async () => {
    const drawing = '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="red" stroke="#abc" /></svg>';
    assert.deepEqual(literalColours(drawing), ["#abc"]);
    assert.deepEqual(await namedColours("logo.svg", drawing), ["red"]);
  });

  it("scans every page, style sheet, drawing and script of the console, outside dependencies, build and tests", async () => {
    const root = await mkdtemp(join(tmpdir(), "oqas-web-"));
    try {
      for (const file of [
        "index.html",
        "README.md",
        "vite.config.mjs",
        "public/logo.svg",
        "src/a.jsx",
        "src/b.js",
        "src/c.ts",
        "src/d/e.css",
        TOKENS,
        "node_modules/x/index.js",
        "dist/a.js",
        "test/a.test.ts",
        "src/test/f.tsx",
      ]) {
        await mkdir(dirname(join(root, file)), { recursive: true });
        await writeFile(join(root, file), "");
      }
      assert.deepEqual(sources(pathToFileURL(`${root}/`)), [
        "index.html",
        "public/logo.svg",
        "src/a.jsx",
        "src/b.js",
        "src/c.ts",
        "src/d/e.css",
        "src/test/f.tsx",
        "vite.config.mjs",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
