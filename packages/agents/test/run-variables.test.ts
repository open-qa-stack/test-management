import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ResolvedConfig } from "@open-qa-stack/domain";
import { runVariables, variableErrors } from "../src/designer/spec-rules.ts";

/** An application with a test account, and one whose API asks a key, without accounts. */
const CONFIG = {
  applications: [
    {
      id: "shop",
      authentication: { method: "form", accounts: [{ name: "demo", usernameEnv: "SHOP_USERNAME", passwordEnv: "SHOP_PASSWORD" }] },
      environments: [{ name: "local", uiUrl: "http://shop.test" }],
    },
    {
      id: "core",
      authentication: { method: "none" },
      environments: [
        {
          name: "local",
          apis: [
            { name: "open", baseUrl: "http://core.test" },
            { name: "keyed", baseUrl: "http://core.test/v2", key: { header: "Authorization", valueEnv: "CORE_KEY" } },
          ],
        },
      ],
    },
  ],
} as unknown as ResolvedConfig;

describe("the variables a run gives the tests", () => {
  it("are the environment, the addresses of each application and of its API, the credentials of its accounts and the keys of its APIs", () => {
    assert.deepEqual(runVariables(CONFIG), [
      "OQAS_ENVIRONMENT",
      "OQAS_BASE_URL_SHOP",
      "OQAS_API_URL_SHOP",
      "SHOP_USERNAME",
      "SHOP_PASSWORD",
      "OQAS_BASE_URL_CORE",
      "OQAS_API_URL_CORE",
      "CORE_KEY",
    ]);
  });

  it("are the only ones a test may read, by name or by index, each refused once", () => {
    const variables = runVariables(CONFIG);
    assert.deepEqual(variableErrors('fill(process.env.SHOP_USERNAME!); goto(process.env["OQAS_BASE_URL_SHOP"]);', variables), []);
    assert.deepEqual(
      variableErrors("fill(process.env.SHOP_LOGIN!); fill(process.env[ 'SHOP_LOGIN' ]!); fill(process.env[`CORE_TOKEN`]!);", variables).map((error) =>
        error.slice(0, error.indexOf(",")),
      ),
      ["The test reads process.env.SHOP_LOGIN", "The test reads process.env.CORE_TOKEN"],
    );
  });
});
