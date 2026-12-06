import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "vitest";

const SOURCES = new URL("../src/", import.meta.url);

/** The tiers of the design system, from the lowest: each may build on those under it, never on those above. */
const TIERS = ["foundations", "components", "patterns"] as const;

/** Every module of a tier, by its path from `src/`. */
const modulesOf = (tier: string): string[] =>
  (readdirSync(new URL(`${tier}/`, SOURCES), { recursive: true }) as string[]).filter((path) => /\.tsx?$/.test(path)).map((path) => `${tier}/${path}`);

/** The tier each relative import of a module reaches. */
const reached = (path: string): string[] =>
  [...readFileSync(new URL(path, SOURCES), "utf8").matchAll(/from "(\.{1,2}\/[^"]+)"/g)].map(
    (match) => new URL(match[1]!, new URL(path, SOURCES)).pathname.slice(SOURCES.pathname.length).split("/")[0]!,
  );

describe("the tiers of the design system", () => {
  it("hold every module in a tier: the foundations, the components or the patterns", () => {
    const loose = (readdirSync(SOURCES) as string[]).filter((entry) => /\.tsx?$/.test(entry));
    assert.deepEqual(loose, ["index.ts"]);
  });

  it("build each tier on the tiers under it alone", () => {
    const offences = TIERS.flatMap((tier, rank) =>
      modulesOf(tier).flatMap((path) =>
        reached(path)
          .filter((target) => TIERS.indexOf(target as (typeof TIERS)[number]) > rank)
          .map((target) => `${path} reaches ${target}`),
      ),
    );
    assert.deepEqual(offences, []);
  });

  it("export every tier from the entry, the foundations first", () => {
    const tiers = [...readFileSync(new URL("index.ts", SOURCES), "utf8").matchAll(/from "\.\/(\w+)\//g)].map((match) => match[1]!);
    assert.deepEqual([...new Set(tiers)], [...TIERS]);
  });
});
