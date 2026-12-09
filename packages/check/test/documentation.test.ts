import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const LANGUAGES = ["en", "fr"] as const;

/** The pages of the documentation in a language, relative to its folder. */
function pages(language: string): string[] {
  const folder = join(ROOT, "docs", language);
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".md"))
    .sort();
}

/** Every Markdown file of the documentation and the readmes that lead to it. */
function documents(): string[] {
  const roots = ["README.md", "CONTRIBUTING.md"].map((file) => join(ROOT, file));
  const docs = LANGUAGES.flatMap((language) => pages(language).map((page) => join(ROOT, "docs", language, page)));
  const readmes = ["apps", "packages"].flatMap((group) =>
    readdirSync(join(ROOT, group))
      .map((name) => join(ROOT, group, name, "README.md"))
      .filter((file) => existsSync(file)),
  );
  return [...roots, ...docs, ...readmes];
}

describe("the documentation", () => {
  it("has every page in English and in French", () => {
    assert.deepEqual(pages("fr"), pages("en"));
  });

  it("links to nothing that does not exist", () => {
    const broken = documents().flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/\]\(([^)\s]+)\)|(?:href|src)="([^"]+)"/g)]
        .map((match) => (match[1] ?? match[2])!.split("#")[0]!)
        .filter((target) => target !== "" && !/^[a-z]+:/.test(target))
        .filter((target) => !existsSync(join(dirname(file), target)))
        .map((target) => `${relative(ROOT, file)} → ${target}`),
    );
    assert.deepEqual(broken, []);
  });
});
