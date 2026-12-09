import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "vitest";
import { DEFAULT_REPOSITORY, validateConfig, type CharterSettings } from "@open-qa-stack/domain";
import { moduleSyntax } from "@open-qa-stack/tools";
import { CHARTER_DOC_FILES, documentedSection, renderRules } from "../scripts/emit-charter-doc.ts";
import { DESIGNER_EXAMPLE } from "./designer-example.ts";
import { DEFAULT_CHARTER, writerCharter, resolveCharter, reviewerCharter, type ActiveRule, type CharterResolution } from "../src/index.ts";

const NO_CHANGE: Required<CharterSettings> = { disable: [], add: [] };
const COMPOSERS = { writer: writerCharter, reviewer: reviewerCharter } as const;

function rulesOf(resolution: CharterResolution): ActiveRule[] {
  if (!resolution.ok) throw new Error(`expected the charter to resolve: ${JSON.stringify(resolution.errors)}`);
  return resolution.rules;
}

/** Positions of the rule identifiers in instructions, in the order they appear. */
function listedIds(instructions: string): string[] {
  return [...instructions.matchAll(/^- ([A-Z]+(?:-[A-Z0-9]+)+): /gm)].map((m) => m[1]!);
}

describe("criterion 1 — the charter lists its rules with identifier, statement, rationale and example", () => {
  it("gives every rule its four fields, and a Playwright documentation page as the source of its rationale", () => {
    assert.ok(DEFAULT_CHARTER.length > 0);
    for (const rule of DEFAULT_CHARTER) {
      for (const field of ["id", "statement", "rationale", "example"] as const) {
        assert.ok(rule[field].trim().length > 0, `${rule.id}: ${field}`);
      }
      assert.match(rule.source, /^https:\/\/playwright\.dev\/docs\//, rule.id);
    }
  });

  it("gives each rule a unique identifier of the form PW-<TOPIC>-<number>", () => {
    const ids = DEFAULT_CHARTER.map((rule) => rule.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^PW-[A-Z]+-\d{2}$/);
  });

  it("covers locators, assertions, neutralised tests, waits, isolation, data, steps, screenshots, environments, invented values and layout", () => {
    const topics = new Set(DEFAULT_CHARTER.map((rule) => rule.id.split("-")[1]!));
    assert.deepEqual([...topics].sort(), ["ASSERT", "DATA", "ENV", "FACT", "ISO", "KEEP", "LOC", "ORG", "SHOT", "STEP", "WAIT"]);
  });

  it("cannot be changed at run time", () => {
    assert.ok(Object.isFrozen(DEFAULT_CHARTER));
  });
});

describe("criterion 2 — without changes, what the instructions of the writer and the reviewer say of the charter holds every rule by its identifier", () => {
  const rules = rulesOf(resolveCharter(NO_CHANGE));

  it("keeps every rule of the charter, in order", () => {
    assert.deepEqual(
      rules.map((rule) => rule.id),
      DEFAULT_CHARTER.map((rule) => rule.id),
    );
  });

  it("lists every rule in the reviewer instructions, with its statement, rationale and example", () => {
    const instructions = reviewerCharter(rules, DEFAULT_REPOSITORY);
    assert.deepEqual(
      listedIds(instructions),
      DEFAULT_CHARTER.map((rule) => rule.id),
    );
    for (const rule of DEFAULT_CHARTER) {
      assert.ok(instructions.includes(`- ${rule.id}: ${rule.statement}\n  Why: ${rule.rationale}`), rule.id);
      for (const line of rule.example.split("\n")) assert.ok(instructions.includes(`\n    ${line}`), `${rule.id}: ${line}`);
    }
  });

  it("lists every rule in the writer instructions in one line, its identifier and its statement, without rationale or example", () => {
    const instructions = writerCharter(rules, DEFAULT_REPOSITORY);
    const heading = "a finding names the rule and shows an example.\n";
    const charter = instructions.slice(instructions.indexOf(heading) + heading.length, instructions.indexOf("\n\nTests of an application go in"));
    assert.equal(charter, DEFAULT_CHARTER.map((rule) => `- ${rule.id}: ${rule.statement}`).join("\n"));
    assert.ok(!instructions.includes("Why: "));
  });

  it("gives the reviewer the folders of the repository layout, and the writer the folder of its tests only", () => {
    const layout = { ...DEFAULT_REPOSITORY, appsDir: "tests", blocksDir: "blocks", journeysDir: "journeys" };
    const reviewer = reviewerCharter(rules, layout);
    assert.ok(reviewer.includes("- Tests of an application: tests/<application id>/tests/<domain>/<functionality>/"));
    assert.ok(reviewer.includes("- Blocks of an application: tests/<application id>/blocks/"));
    assert.ok(reviewer.includes("- Journeys across applications: journeys/<application id>/<domain>/<functionality>/, under the application they start in"));
    const writer = writerCharter(rules, layout);
    assert.ok(writer.endsWith("\n\nTests of an application go in tests/<application id>/tests/<domain>/<functionality>/. The harness names the file."));
    assert.doesNotMatch(writer, /Blocks of an application|Journeys across applications/);
  });
});

describe("criterion 3 — a disabled rule leaves the instructions; an unknown one is refused at its path", () => {
  it("leaves PW-WAIT-01 out of both instructions when the configuration disables it with a reason", () => {
    const rules = rulesOf(resolveCharter({ disable: [{ rule: "PW-WAIT-01", reason: "The legacy grid has no loading state." }], add: [] }));
    for (const compose of Object.values(COMPOSERS)) {
      const instructions = compose(rules, DEFAULT_REPOSITORY);
      assert.ok(!instructions.includes("PW-WAIT-01"));
      assert.deepEqual(
        listedIds(instructions),
        DEFAULT_CHARTER.map((rule) => rule.id).filter((id) => id !== "PW-WAIT-01"),
      );
    }
  });

  it("refuses an unknown rule with an error that names its path", () => {
    const resolution = resolveCharter({
      disable: [
        { rule: "PW-WAIT-01", reason: "r" },
        { rule: "PW-NAP-01", reason: "r" },
      ],
      add: [],
    });
    assert.deepEqual(resolution, {
      ok: false,
      errors: [{ kind: "reference", path: "/charter/disable/1/rule", rule: "unknown-charter-rule", message: "No rule of the charter has this identifier." }],
    });
  });

  it("refuses a file whose rule identifier is malformed before the charter is resolved", () => {
    const result = validateConfig(configWith({ disable: [{ rule: "pw-wait-01", reason: "r" }] }), {});
    assert.ok(!result.ok);
    assert.deepEqual(
      result.errors.map((e) => [e.path, e.rule]),
      [["/charter/disable/0/rule", "charter-rule-id"]],
    );
  });
});

describe("criterion 4 — a rule added by the configuration comes after the default rules", () => {
  const added = [
    { id: "TEAM-TAG-01", statement: "Tag every test with its domain.", reason: "The nightly run selects tests by domain." },
    { id: "TEAM-TAG-02", statement: "Tag smoke tests with @smoke.", reason: "Deployments run them first." },
  ];

  for (const [role, compose] of Object.entries(COMPOSERS)) {
    it(`lists the added rules last in the ${role} instructions, in the order of the file, with their reason`, () => {
      const instructions = compose(rulesOf(resolveCharter({ disable: [], add: added })), DEFAULT_REPOSITORY);
      assert.deepEqual(listedIds(instructions), [...DEFAULT_CHARTER.map((rule) => rule.id), "TEAM-TAG-01", "TEAM-TAG-02"]);
    });
  }

  it("gives the reviewer the reason of an added rule as its rationale", () => {
    const instructions = reviewerCharter(rulesOf(resolveCharter({ disable: [], add: added })), DEFAULT_REPOSITORY);
    assert.ok(instructions.includes("- TEAM-TAG-01: Tag every test with its domain.\n  Why: The nightly run selects tests by domain.\n- TEAM-TAG-02"));
  });

  it("refuses an added rule that takes the identifier of a default rule", () => {
    const resolution = resolveCharter({ disable: [{ rule: "PW-NAP-01", reason: "r" }], add: [{ id: "PW-LOC-01", statement: "s", reason: "r" }] });
    assert.ok(!resolution.ok);
    assert.deepEqual(
      resolution.errors.map((e) => [e.kind, e.path, e.rule]),
      [
        ["reference", "/charter/disable/0/rule", "unknown-charter-rule"],
        ["structure", "/charter/add/0/id", "duplicate"],
      ],
    );
  });
});

describe("criterion 5 — the charter and its composition are tested without model or network", () => {
  it("imports nothing but its own modules and the types of the configuration", () => {
    const dir = new URL("../src/charter/", import.meta.url);
    for (const file of readdirSync(dir)) {
      const source = readFileSync(new URL(file, dir), "utf8");
      for (const [, statement, specifier] of source.matchAll(/^(import .*) from "([^"]+)";$/gm)) {
        assert.ok(specifier!.startsWith("./") || (specifier === "@open-qa-stack/domain" && statement!.startsWith("import type ")), `${file}: ${specifier}`);
      }
    }
  });

  it("composes the same instructions twice, with fetch refused", () => {
    const original = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new Error("network refused"));
    try {
      const compose = () => writerCharter(rulesOf(resolveCharter(NO_CHANGE)), DEFAULT_REPOSITORY);
      assert.equal(compose(), compose());
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("the worked test", () => {
  it("parses as TypeScript and imports the test runner only", async () => {
    const syntax = await moduleSyntax(DESIGNER_EXAMPLE);
    assert.ok(syntax.ok);
    assert.deepEqual(syntax.imports, [{ module: "@playwright/test", line: 1 }]);
  });

  it("attaches a screenshot at the end of each step, and opens a relative path", () => {
    const steps = DESIGNER_EXAMPLE.split("await test.step(").slice(1);
    assert.equal(steps.length, 2);
    for (const step of steps) assert.match(step, /await testInfo\.attach\([^\n]*await page\.screenshot\(\)[^\n]*\n {2}\}\);/);
    assert.deepEqual(
      [...DESIGNER_EXAMPLE.matchAll(/goto\("([^"]*)"\)/g)].map((m) => m[1]),
      ["/orders"],
    );
  });
});

describe("criterion 6 — the documentation describes the charter and how to tune it", () => {
  for (const file of CHARTER_DOC_FILES) {
    const doc = readFileSync(file, "utf8");

    it(`lists every rule exactly as the charter holds it, in ${file}`, () => {
      assert.equal(documentedSection(doc, "rules"), renderRules());
    });

    it(`has a tuning example that the configuration and the charter accept, in ${file}`, () => {
      const block = /```json\n([\s\S]*?)```/.exec(doc)![1]!;
      const { charter } = JSON.parse(block) as { charter: CharterSettings };
      const result = validateConfig(configWith(charter), {});
      assert.ok(result.ok, JSON.stringify(result));
      assert.equal(resolveCharter(result.config.charter).ok, true);
    });
  }
});

/** A minimal configuration file with the given charter changes. */
function configWith(charter: CharterSettings): string {
  return JSON.stringify({
    formatVersion: 1,
    applications: [
      { id: "shop", name: "Shop", type: "web", authentication: { method: "none" }, environments: [{ name: "local", uiUrl: "http://localhost:3000" }] },
    ],
    knowledge: [],
    charter,
    model: { mode: "provider-key", provider: "openai", baseUrl: "http://localhost:1234/v1", model: "local-model" },
    autonomy: { level: "bounded", task: { maxIterations: 5, maxMinutes: 10, maxActions: 200 } },
  });
}
