import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Application } from "@open-qa-stack/domain";
import { apiContextLine, firstApiKeys, onApiContext } from "../src/designer/api-context.ts";

const KEY = { header: "X-Api-Key", valueEnv: "DESK_KEY" };

/** An application of the identifier given, whose environment local has the APIs given. */
const application = (id: string, apis?: Application["environments"][number]["apis"]): Application => ({
  id,
  name: id,
  type: "api",
  authentication: { method: "none" },
  environments: [{ name: "local", ...(apis === undefined ? {} : { apis }) }],
});

describe("the request context of the API a test of the screens calls", () => {
  it("sends a key without a prefix as it is", () => {
    assert.equal(
      apiContextLine("customer-desk", KEY),
      'const customerDeskApi = await playwright.request.newContext({ baseURL: process.env.OQAS_API_URL_CUSTOMER_DESK, extraHTTPHeaders: { "X-Api-Key": `${process.env.DESK_KEY!}` } });',
    );
  });

  it("sends each call with it, asserts that it succeeded, and leaves the other lines as they are", () => {
    assert.deepEqual(onApiContext(['const response2 = await request.get("tickets");', "const body2 = await response2.json();"], "desk"), [
      'const response2 = await deskApi.get("tickets");',
      "await expect(response2).toBeOK();",
      "const body2 = await response2.json();",
    ]);
  });

  it("is given the key of the first API of each application that asks one, in the environment alone", () => {
    const keyed = application("desk", [
      { name: "core", baseUrl: "http://desk.test", key: KEY },
      { name: "admin", baseUrl: "http://desk.test/admin", key: { ...KEY, valueEnv: "ADMIN_KEY" } },
    ]);
    const open = application("ledger", [{ name: "core", baseUrl: "http://ledger.test" }]);
    const elsewhere = { ...keyed, id: "shop", environments: [{ ...keyed.environments[0]!, name: "staging" }] };
    assert.deepEqual(firstApiKeys([keyed, open, application("screens"), elsewhere], "local"), { desk: KEY });
  });
});
