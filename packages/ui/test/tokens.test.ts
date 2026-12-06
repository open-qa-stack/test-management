import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "vitest";

const SOURCES = new URL("../src/", import.meta.url);
const PRIMITIVES = "foundations/tokens/primitives.css";
const SEMANTIC = "foundations/tokens/semantic.css";

/** Every file of the sources, by its path from `src/`. */
const FILES = (readdirSync(SOURCES, { recursive: true }) as string[]).filter((path) => /\.(css|tsx?)$/.test(path)).map((path) => path.replaceAll("\\", "/"));

/** A file of the sources, its comments left out. */
const read = (path: string): string => readFileSync(new URL(path, SOURCES), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The custom properties a sheet declares. */
const declared = (path: string): Set<string> => new Set([...read(path).matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]!));

/** The custom properties a source reads. */
const used = (path: string): string[] => [...read(path).matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]!);

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/gi;
const COMPONENT_SHEETS = FILES.filter(
  (path) => !path.startsWith("foundations/tokens/") && path.endsWith(".css") && path !== "base.css" && path !== "styles.css",
);

describe("the tiers of the tokens", () => {
  it("write every colour in the primitives, and nowhere else", () => {
    for (const path of FILES.filter((file) => file !== PRIMITIVES)) assert.deepEqual(read(path).match(COLOUR) ?? [], [], `${path} writes a colour`);
    assert.ok((read(PRIMITIVES).match(COLOUR) ?? []).length > 40);
  });

  it("declare custom properties in the tokens alone", () => {
    for (const path of FILES.filter((file) => !file.startsWith("foundations/tokens/")))
      assert.deepEqual([...declared(path)], [], `${path} declares a custom property`);
  });

  it("read in the semantic tier only what the two tiers declare", () => {
    const known = new Set([...declared(PRIMITIVES), ...declared(SEMANTIC)]);
    for (const name of used(SEMANTIC)) assert.ok(known.has(name), `${SEMANTIC} reads ${name}, which no tier declares`);
  });

  it("let a component read the semantic tier, and never a primitive", () => {
    const semantic = declared(SEMANTIC);
    const primitives = declared(PRIMITIVES);
    for (const path of [...COMPONENT_SHEETS, "base.css"]) {
      for (const name of used(path)) {
        assert.ok(!primitives.has(name), `${path} reads the primitive ${name}`);
        assert.ok(semantic.has(name), `${path} reads ${name}, which the semantic tier does not declare`);
      }
    }
  });

  it("write no length in a component that is not a token", () => {
    for (const path of [...COMPONENT_SHEETS, "base.css"])
      assert.deepEqual(read(path).match(/\b\d+(?:\.\d+)?(?:px|rem)\b/g) ?? [], [], `${path} writes a length`);
  });

  it("build every sheet of a component into the styles of the package", () => {
    const styles = read("styles.css");
    for (const path of [PRIMITIVES, SEMANTIC, "base.css", ...COMPONENT_SHEETS]) assert.ok(styles.includes(`"./${path}"`), `styles.css leaves out ${path}`);
  });

  it("prefix every class of a component, so that the design system never meets the class of a page", () => {
    for (const path of COMPONENT_SHEETS) {
      const classes = [...read(path).matchAll(/\.([a-z][\w-]*)/g)].map((match) => match[1]!).filter((name) => !/^\d/.test(name));
      for (const name of classes) assert.ok(name.startsWith("oq-"), `${path} styles .${name}`);
    }
  });
});
