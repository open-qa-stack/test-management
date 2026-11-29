import assert from "node:assert/strict";
import type { ConfiguredApplication } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { accountsReport } from "../../src/configuration/accounts-report.ts";

/** An application with two accounts, one unnamed, and four environments: with an interface, with an API alone, with neither, unnamed. */
const APPLICATION = {
  id: "shop",
  name: "Shop",
  type: "web",
  authentication: {
    method: "form",
    accounts: [
      { name: "clerk", usernameEnv: "CLERK_USER", passwordEnv: "CLERK_PASSWORD" },
      { name: "", usernameEnv: "OTHER_USER", passwordEnv: "OTHER_PASSWORD" },
    ],
  },
  environments: [
    { name: "local", uiUrl: "http://shop.test/" },
    { name: "api-only", uiUrl: "", apis: [{ name: "backend", baseUrl: "http://api.test/" }] },
    { name: "bare", apis: [{ name: "backend", baseUrl: "" }] },
    { name: "" },
  ],
} as ConfiguredApplication;

describe("the test of the accounts of an application", () => {
  it("tests the address of each environment that has one: its interface, or else its first API", () => {
    assert.deepEqual(accountsReport("/applications/0", APPLICATION, { values: {}, secrets: undefined, addressChecks: undefined }).pointers, [
      "/applications/0/environments/0/uiUrl",
      "/applications/0/environments/1/apis/0/baseUrl",
    ]);
  });

  it("tells for each account whether its identifier and its password have a value, saved, from the environment, typed or missing", () => {
    const { lines } = accountsReport("/applications/0", APPLICATION, {
      values: { CLERK_PASSWORD: "typed" },
      addressChecks: undefined,
      secrets: [
        { name: "CLERK_USER", kind: "account_username", paths: [], source: "saved" },
        { name: "OTHER_PASSWORD", kind: "account_password", paths: [], source: "environment" },
        { name: "OTHER_USER", kind: "account_username", paths: [], source: "missing" },
      ],
    });
    assert.deepEqual(lines.slice(0, 2), [
      { name: "clerk", found: "identifiant renseigné, mot de passe tapé, à enregistrer" },
      { name: "n° 2", found: "identifiant manquant, mot de passe renseigné" },
    ]);
    assert.equal(
      accountsReport("/a", APPLICATION, { values: {}, secrets: undefined, addressChecks: undefined }).lines[0]!.found,
      "identifiant manquant, mot de passe manquant",
    );
  });

  it("tells of an application without accounts its environments alone", () => {
    const bare = { ...APPLICATION, authentication: { method: "none" }, environments: [APPLICATION.environments[0]!] } as ConfiguredApplication;
    assert.deepEqual(accountsReport("/a", bare, { values: {}, secrets: undefined, addressChecks: undefined }).lines, [
      { name: "local", found: "adresse pas encore testée" },
    ]);
  });

  it("tells for each environment what the latest test of its address found, or why there is none", () => {
    const at = "/applications/0";
    const lines = (addressChecks: Parameters<typeof accountsReport>[2]["addressChecks"]) =>
      accountsReport(at, APPLICATION, { values: {}, secrets: undefined, addressChecks })
        .lines.slice(2)
        .map(({ name, found }) => `${name}: ${found}`);
    assert.deepEqual(lines(undefined), [
      "local: adresse pas encore testée",
      "api-only: adresse pas encore testée",
      "bare: aucune adresse à tester",
      "n° 4: aucune adresse à tester",
    ]);
    assert.deepEqual(
      lines({
        [`${at}/environments/0/uiUrl`]: { address: "http://shop.test/", check: { state: "answers", url: "http://shop.test/", status: 200 } },
        [`${at}/environments/1/apis/0/baseUrl`]: { address: "http://api.test/" },
      }).slice(0, 2),
      ["local: Répond (200).", "api-only: Test en cours…"],
    );
    assert.deepEqual(
      lines({
        [`${at}/environments/0/uiUrl`]: { address: "http://old.test/", check: { state: "answers", url: "http://old.test/", status: 200 } },
        [`${at}/environments/1/apis/0/baseUrl`]: { address: "http://api.test/", failure: "the instance is down" },
      }).slice(0, 2),
      ["local: adresse pas encore testée", "api-only: Le test n’a pas pu se faire : the instance is down"],
    );
  });
});
