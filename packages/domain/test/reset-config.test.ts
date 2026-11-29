import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { MAX_RESET_INSTRUCTIONS } from "../src/index.ts";
import { errorsOf, validateVariant } from "./helpers.ts";

type Applications = (Record<string, unknown> & { environments: Record<string, unknown>[] })[];

describe("the command that resets the data of an application is read from it and from each of its environments", () => {
  it("is left out when absent, and as given otherwise", () => {
    const absent = validateVariant(() => undefined);
    assert.ok(absent.ok);
    assert.deepEqual([absent.config.applications[0]!.resetCommand, absent.config.applications[0]!.environments[0]!.resetCommand], [undefined, undefined]);
    const given = validateVariant((config) => {
      const [application] = config["applications"] as Applications;
      application!["resetCommand"] = "npm run reset";
      application!.environments[0]!["resetCommand"] = "docker compose down -v";
    });
    assert.ok(given.ok);
    assert.deepEqual(
      [given.config.applications[0]!.resetCommand, given.config.applications[0]!.environments[0]!.resetCommand],
      ["npm run reset", "docker compose down -v"],
    );
  });

  it("refuses an empty command, with its JSON path", () => {
    const errors = errorsOf(
      validateVariant((config) => {
        const [application] = config["applications"] as Applications;
        application!["resetCommand"] = "";
        application!.environments[0]!["resetCommand"] = "";
      }),
    );
    for (const path of ["/applications/0/resetCommand", "/applications/0/environments/0/resetCommand"])
      assert.ok(
        errors.some((error) => error.path === path),
        path,
      );
  });
});

describe("how the person explains that the data of an application are put back is read from it and from each of its environments", () => {
  it("is kept as given, and refused empty or longer than its bound, with its JSON path", () => {
    const given = validateVariant((config) => {
      const [application] = config["applications"] as Applications;
      application!["resetInstructions"] = "Press Reset on /admin.";
      application!.environments[0]!["resetInstructions"] = "Remove what starts with Oqas.";
    });
    assert.ok(given.ok);
    assert.deepEqual(
      [given.config.applications[0]!.resetInstructions, given.config.applications[0]!.environments[0]!.resetInstructions],
      ["Press Reset on /admin.", "Remove what starts with Oqas."],
    );
    const errors = errorsOf(
      validateVariant((config) => {
        const [application] = config["applications"] as Applications;
        application!["resetInstructions"] = "";
        application!.environments[0]!["resetInstructions"] = "x".repeat(MAX_RESET_INSTRUCTIONS + 1);
      }),
    );
    for (const path of ["/applications/0/resetInstructions", "/applications/0/environments/0/resetInstructions"])
      assert.ok(
        errors.some((error) => error.path === path),
        path,
      );
  });
});
