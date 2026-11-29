import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { resetApplications, resetCommandOf, resetInstructionsOf, type Application } from "../src/index.ts";

const SHOP: Application = {
  id: "shop",
  name: "Shop",
  type: "web",
  authentication: { method: "none" },
  resetCommand: "npm run reset",
  environments: [{ name: "local" }, { name: "staging", resetCommand: "./reset-staging.sh" }],
};

describe("the command that resets the data of an application in an environment", () => {
  it("is that of the environment, or else that of the application, and none for an environment the application lacks", () => {
    assert.deepEqual(
      ["local", "staging", "production"].map((environment) => resetCommandOf(SHOP, environment)),
      ["npm run reset", "./reset-staging.sh", undefined],
    );
    const { resetCommand: _given, ...unreset } = SHOP;
    assert.equal(resetCommandOf({ ...unreset, environments: [{ name: "local" }] }, "local"), undefined);
    assert.deepEqual(resetApplications([SHOP, { ...unreset, id: "desk", environments: [{ name: "local" }] }], "local"), ["shop"]);
  });
});

describe("how the person explains that the data of an application are put back in an environment", () => {
  it("is that of the environment, or else that of the application, and none for an environment the application lacks", () => {
    const explained: Application = {
      ...SHOP,
      resetInstructions: "Press Reset on /admin.",
      environments: [{ name: "local" }, { name: "staging", resetInstructions: "Remove what starts with Oqas." }],
    };
    assert.deepEqual(
      ["local", "staging", "production"].map((environment) => resetInstructionsOf(explained, environment)),
      ["Press Reset on /admin.", "Remove what starts with Oqas.", undefined],
    );
  });
});
