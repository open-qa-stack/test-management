import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { configurationRefusal, type VariableSections } from "../src/index.ts";
import { sayingOf } from "../src/sessions/index.ts";
import { refusalParts } from "../src/sessions/thread/refusal-parts.ts";

/** A configuration that reads a variable at each place one can be named. */
const CONFIG = {
  applications: [
    {
      id: "core",
      name: "Customer Core",
      authentication: { method: "form", accounts: [{ name: "agent", usernameEnv: "CORE_USER", passwordEnv: "CORE_PASSWORD" }] },
      environments: [
        { name: "local", apis: [{ name: "customer-core", baseUrl: "http://localhost:8110", key: { header: "Authorization", valueEnv: "CORE_KEY" } }] },
      ],
    },
  ],
  knowledge: [{ type: "postgresql", id: "core-db", connectionStringEnv: "CORE_DB_URL" }],
  model: { mode: "provider-key", apiKeyEnv: "MODEL_KEY" },
} as unknown as VariableSections;

/** The refusal of a variable that is not set at a place, as the harness journals it. */
const missing = (path: string): string =>
  configurationRefusal(CONFIG, { kind: "environment", path, rule: "env-var-missing", message: "Environment variable X is not set." });

describe("what the harness says of an error of the configuration found where the instance runs", () => {
  it("says which variable is not set, what the configuration reads it as, and what to do, in a form a presentation words again", () => {
    const cases: readonly (readonly [string, string, Readonly<Record<string, string>>])[] = [
      [
        "/applications/0/environments/0/apis/0/key/valueEnv",
        "variableMissingApiKey",
        { name: "CORE_KEY", api: "customer-core", application: "Customer Core", environment: "local" },
      ],
      [
        "/applications/0/authentication/accounts/0/usernameEnv",
        "variableMissingUsername",
        { name: "CORE_USER", account: "agent", application: "Customer Core" },
      ],
      [
        "/applications/0/authentication/accounts/0/passwordEnv",
        "variableMissingPassword",
        { name: "CORE_PASSWORD", account: "agent", application: "Customer Core" },
      ],
      ["/knowledge/0/connectionStringEnv", "variableMissingConnection", { name: "CORE_DB_URL", source: "core-db" }],
      ["/model/apiKeyEnv", "variableMissingModelKey", { name: "MODEL_KEY" }],
    ];
    for (const [path, code, values] of cases) {
      const refusal = missing(path);
      assert.match(refusal, /^\[CONFIG-VARIABLE\] The configuration was refused: The variable /);
      const { subject, reason } = refusalParts(refusal.replace("[CONFIG-VARIABLE] ", ""));
      assert.deepEqual(sayingOf(subject!), { code: "configurationRefused", values: {} });
      assert.deepEqual(sayingOf(reason), { code, values }, path);
    }
  });

  it("says where any other error is and what it says", () => {
    assert.equal(
      configurationRefusal(CONFIG, { kind: "structure", path: "/applications/0/id", rule: "slug", message: "Expected a slug." }),
      "/applications/0/id: Expected a slug.",
    );
    // A variable the configuration does not name where the error points is said as the error is.
    assert.equal(missing("/nowhere"), "/nowhere: Environment variable X is not set.");
  });
});
