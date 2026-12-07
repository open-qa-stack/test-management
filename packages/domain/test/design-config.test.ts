import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { languageOf, type OqasConfig } from "../src/index.ts";
import { errorsOf, validateVariant } from "./helpers.ts";

/** How the tests are built, when the configuration does not say. */
const BUILT = {
  architecture: "page-objects",
  fixturesFile: "apps/shared/fixtures.ts",
  apiTests: true,
  visualTests: true,
  visualTolerance: 0.01,
  passes: "by-level",
  testLanguage: "en",
};

describe("the review of a plan for duplicates is read from the configuration", () => {
  it("is asked when absent, and as given otherwise", () => {
    const absent = validateVariant(() => undefined);
    assert.ok(absent.ok);
    assert.deepEqual(absent.config.design, {
      reviewPlan: true,
      reviewTests: true,
      reviewCode: true,
      reference: true,
      levels: ["smoke", "functional", "business"],
      ...BUILT,
    });
    const given = validateVariant((config) => (config["design"] = { reviewPlan: false }));
    assert.ok(given.ok);
    assert.deepEqual(given.config.design, {
      reviewPlan: false,
      reviewTests: true,
      reviewCode: true,
      reference: true,
      levels: ["smoke", "functional", "business"],
      ...BUILT,
    });
  });

  it("refuses a value that is no boolean, and a key it does not know, with their JSON paths", () => {
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { reviewPlan: "yes" }))).some((error) => error.path === "/design/reviewPlan"));
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { reviewEverything: true }))).some((error) => error.path.startsWith("/design")));
  });
});

describe("the levels of the pyramid of tests asked are read from the configuration", () => {
  it("are those given, and refuses a level it does not know, none at all, and one given twice", () => {
    const given = validateVariant((config) => (config["design"] = { levels: ["functional", "end-to-end"] }));
    assert.ok(given.ok);
    assert.deepEqual(given.config.design.levels, ["functional", "end-to-end"]);
    for (const levels of [["unit"], [], ["smoke", "smoke"]])
      assert.ok(
        errorsOf(validateVariant((config) => (config["design"] = { levels }))).some((error) => error.path.startsWith("/design/levels")),
        JSON.stringify(levels),
      );
  });
});

describe("how the tests are built is read from the configuration", () => {
  it("is as given, with the fixtures in the folder of the applications unless their file is named", () => {
    const moved = validateVariant((config) => {
      config["repository"] = { appsDir: "tests" };
      config["design"] = { architecture: "fixtures" };
    });
    assert.ok(moved.ok);
    assert.deepEqual([moved.config.design.architecture, moved.config.design.fixturesFile], ["fixtures", "tests/shared/fixtures.ts"]);
    const named = validateVariant((config) => (config["design"] = { architecture: "standalone", fixturesFile: "support/test.ts" }));
    assert.ok(named.ok);
    assert.deepEqual([named.config.design.architecture, named.config.design.fixturesFile], ["standalone", "support/test.ts"]);
  });

  it("refuses an architecture it does not know, and a path that is none", () => {
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { architecture: "pom" }))).some((error) => error.path === "/design/architecture"));
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { fixturesFile: "" }))).some((error) => error.path === "/design/fixturesFile"));
  });
});

describe("the visual tests are read from the configuration", () => {
  it("are as given, and refuses a tolerance that is no share", () => {
    const given = validateVariant((config) => (config["design"] = { visualTests: false, visualTolerance: 0.05 }));
    assert.ok(given.ok);
    assert.deepEqual([given.config.design.visualTests, given.config.design.visualTolerance], [false, 0.05]);
    for (const visualTolerance of [-0.1, 2, "low"])
      assert.ok(
        errorsOf(validateVariant((config) => (config["design"] = { visualTolerance }))).some((error) => error.path === "/design/visualTolerance"),
        String(visualTolerance),
      );
  });
});

describe("how the levels asked are designed is read from the configuration", () => {
  it("is as given, and refuses a way it does not know", () => {
    const given = validateVariant((config) => (config["design"] = { passes: "single" }));
    assert.ok(given.ok);
    assert.equal(given.config.design.passes, "single");
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { passes: "parallel" }))).some((error) => error.path === "/design/passes"));
  });
});

describe("the languages are read from the configuration", () => {
  it("are English when absent, and as given otherwise, apart for the person and for the tests", () => {
    const absent = validateVariant(() => undefined);
    assert.ok(absent.ok);
    assert.deepEqual([absent.config.language, absent.config.design.testLanguage], ["en", "en"]);
    const given = validateVariant((config) => {
      config["language"] = "fr";
      config["design"] = { testLanguage: "en" };
    });
    assert.ok(given.ok);
    assert.deepEqual([given.config.language, given.config.design.testLanguage], ["fr", "en"]);
  });

  it("refuses a language the product does not speak, with its JSON path", () => {
    assert.ok(errorsOf(validateVariant((config) => (config["language"] = "de"))).some((error) => error.path === "/language"));
    assert.ok(errorsOf(validateVariant((config) => (config["design"] = { testLanguage: "fr-FR" }))).some((error) => error.path === "/design/testLanguage"));
  });
});

describe("the language of the configuration in force", () => {
  it("is that of its revision, and English when the revision names none or there is none", () => {
    const revision = { number: 1, origin: "file", recordedAt: "2026-11-18T09:00:00.000Z", fileDigest: "digest" } as const;
    const document: OqasConfig = {
      formatVersion: 1,
      applications: [],
      knowledge: [],
      model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:1/v1", model: "m" },
    };
    assert.equal(languageOf({ revision: { ...revision, document: { ...document, language: "fr" } }, file: "in_step" }), "fr");
    assert.equal(languageOf({ revision: { ...revision, document }, file: "in_step" }), "en");
    assert.equal(languageOf({ file: "missing" }), "en");
  });
});
