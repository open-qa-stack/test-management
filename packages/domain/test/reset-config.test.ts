import assert from "node:assert/strict";
import { describe, it } from "vitest";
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
