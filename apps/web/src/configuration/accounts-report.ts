import type { ConfiguredApplication, SecretState } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { checkText } from "./address-test.tsx";
import type { AddressTest } from "./configuration-state.ts";

/** What the test of the accounts of an application knows: where each variable comes from, and the latest test of each address. */
export interface AccountsKnown {
  /** The variables the configuration in force names, and where the value of each comes from; none before the instance told them. */
  readonly secrets: readonly SecretState[] | undefined;
  /** The values the person typed, by the name of their variable, which wait to be saved. */
  readonly values: Readonly<Record<string, string>>;
  /** The latest test of each address, by the pointer of its field. */
  readonly addressChecks: Readonly<Record<string, AddressTest>> | undefined;
}

/** What the test of the accounts of an application found: the addresses it tests, and a line for each account and each environment. */
export interface AccountsReport {
  /** The pointers of the fields of the addresses to test, one per environment that has one. */
  readonly pointers: readonly string[];
  /** A line for each account, then for each environment: its name, and what was found of it. */
  readonly lines: readonly { readonly name: string; readonly found: string }[];
}

/** The address of an environment its accounts sign in on: that of its interface, or else of its first API; with the pointer of its field. */
function addressOf(at: string, application: ConfiguredApplication, index: number): { readonly pointer: string; readonly address: string } | undefined {
  const environment = application.environments[index]!;
  if (environment.uiUrl !== undefined && environment.uiUrl !== "") return { pointer: `${at}/environments/${index}/uiUrl`, address: environment.uiUrl };
  const api = environment.apis?.[0]?.baseUrl;
  return api === undefined || api === "" ? undefined : { pointer: `${at}/environments/${index}/apis/0/baseUrl`, address: api };
}

/**
 * What the test of the accounts of an application finds, without a model: whether each account has a value for its
 * identifier and for its password, and whether the address of each environment answers.
 *
 * @remarks
 * A value comes from the environment of the process or was saved on this machine; one the person typed counts, waiting
 * to be saved. The address of an environment is that of its interface, or else of its first API; one that changed since
 * its latest test is not tested yet. No sign-in is tried: no procedure of it is known.
 *
 * @param at - Where the application is in the draft.
 * @param application - The application.
 * @param known - Where the variables come from, what was typed, and the latest tests of the addresses.
 * @returns The addresses to test, and what was found.
 */
export function accountsReport(at: string, application: ConfiguredApplication, known: AccountsKnown): AccountsReport {
  const addresses = application.environments.map((_, index) => addressOf(at, application, index));
  const stateOf = (variable: string): string => {
    if ((known.values[variable] ?? "") !== "") return t("configuration.accounts.typed");
    const source = known.secrets?.find(({ name }) => name === variable)?.source ?? "missing";
    return t(source === "missing" ? "configuration.accounts.missing" : "configuration.accounts.set");
  };
  const answer = (index: number): string => {
    const address = addresses[index];
    if (address === undefined) return t("configuration.accounts.noAddress");
    const test = known.addressChecks?.[address.pointer];
    if (test === undefined || test.address !== address.address) return t("configuration.accounts.untested");
    if (test.failure !== undefined) return t("configuration.address.failed", { reason: test.failure });
    return test.check === undefined ? t("configuration.address.checking") : checkText(test.check);
  };
  const named = (name: string, index: number) => (name === "" ? t("configuration.accounts.unnamed", { number: index + 1 }) : name);
  return {
    pointers: addresses.flatMap((address) => (address === undefined ? [] : [address.pointer])),
    lines: [
      ...(application.authentication.accounts ?? []).map((account, index) => ({
        name: named(account.name, index),
        found: t("configuration.accounts.variables", { username: stateOf(account.usernameEnv), password: stateOf(account.passwordEnv) }),
      })),
      ...application.environments.map((environment, index) => ({ name: named(environment.name, index), found: answer(index) })),
    ],
  };
}
