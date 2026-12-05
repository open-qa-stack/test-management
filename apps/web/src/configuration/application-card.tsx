import { useContext, type ReactNode } from "react";
import { MAX_RESET_INSTRUCTIONS, type ConfiguredApplication, type Environment, type NamedApi } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import {
  AddButton,
  AdvancedFields,
  FlagField,
  choices,
  ChoiceField,
  InputField,
  ItemHead,
  nameOf,
  PlaceErrors,
  RemoveButton,
  SecretField,
  TextField,
} from "./configuration-fields.tsx";
import { AddressTest } from "./address-test.tsx";
import { variableOf } from "./derived-names.ts";
import { EditContext } from "./configuration-edit.ts";

/** A test account of an application. */
export type TestAccount = NonNullable<ConfiguredApplication["authentication"]["accounts"]>[number];

/** The name of an application as a person reads it: its name, or its rank while it has none. */
export const applicationTitle = (application: ConfiguredApplication, rank: number): string =>
  application.name === "" ? t("configuration.application.untitled", { rank: rank + 1 }) : application.name;

/**
 * What an application is: its name, what it exposes and how a user signs in, then, folded, its identifier, the command
 * that resets its data and how the person explains they are put back.
 *
 * @param props - Where the application is in the draft, and the application.
 * @returns The fields.
 */
export function IdentityFields({ at, application }: { readonly at: string; readonly application: ConfiguredApplication }): ReactNode {
  return (
    <>
      <div className="config-fields">
        <InputField pointer={`${at}/name`} label={t("configuration.application.name")} value={application.name} />
        <ChoiceField
          pointer={`${at}/type`}
          label={t("configuration.application.type")}
          value={application.type}
          options={choices(["web", "api", "web-and-api"], (value) => t(`configuration.application.types.${value}`))}
        />
        <ChoiceField
          pointer={`${at}/authentication/method`}
          label={t("configuration.application.method")}
          value={application.authentication.method}
          options={choices(["none", "form"], (value) => t(`configuration.application.methods.${value}`))}
        />
      </div>
      <AdvancedFields pointers={[`${at}/id`, `${at}/resetCommand`, `${at}/resetInstructions`]}>
        <InputField pointer={`${at}/id`} label={t("configuration.application.id")} value={application.id} code hint={t("configuration.application.idHint")} />
        <InputField
          pointer={`${at}/resetCommand`}
          label={t("configuration.application.resetCommand")}
          value={application.resetCommand}
          code
          hint={t("configuration.application.resetCommandHint")}
        />
        <TextField
          pointer={`${at}/resetInstructions`}
          label={t("configuration.application.resetInstructions")}
          value={application.resetInstructions}
          max={MAX_RESET_INSTRUCTIONS}
          hint={t("configuration.application.resetInstructionsHint")}
        />
      </AdvancedFields>
    </>
  );
}

/**
 * A test account: its name, its identifier and its password typed beside the variables that hold them, then, folded,
 * those variables.
 *
 * @param props - Where the account is in the draft, and the account.
 * @returns The fields.
 */
export function AccountFields({ at, account }: { readonly at: string; readonly account: TestAccount }): ReactNode {
  return (
    <>
      <div className="config-fields">
        <InputField pointer={`${at}/name`} label={t("configuration.application.accountName")} value={account.name} />
        <SecretField variable={account.usernameEnv} kind="account_username" />
        <SecretField variable={account.passwordEnv} kind="account_password" />
      </div>
      <AdvancedFields pointers={[`${at}/usernameEnv`, `${at}/passwordEnv`]}>
        <InputField pointer={`${at}/usernameEnv`} label={t("configuration.application.usernameEnv")} value={account.usernameEnv} code />
        <InputField pointer={`${at}/passwordEnv`} label={t("configuration.application.passwordEnv")} value={account.passwordEnv} code />
      </AdvancedFields>
    </>
  );
}

/**
 * The key an API asks of every call: the button that adds one, which carries it in `Authorization` after `Bearer ` and
 * names its variable after the API and the environment; once added, its value typed beside its variable, the button
 * that removes it, then, folded, its header, its prefix and its variable.
 *
 * @param props - Where the API is in the draft, the API, and the name of its environment.
 * @returns The fields.
 */
export function ApiKeyFields({ at, api, environment }: { readonly at: string; readonly api: NamedApi; readonly environment: string }): ReactNode {
  const { click } = useContext(EditContext);
  const { key } = api;
  if (key === undefined)
    return (
      <div className="config-actions">
        <button
          type="button"
          className="btn sm ghost"
          data-set={`${at}/key`}
          data-value={JSON.stringify({ header: "Authorization", prefix: "Bearer ", valueEnv: variableOf(api.name, environment, "key") })}
          onClick={click}
        >
          {t("configuration.application.addKey")}
        </button>
      </div>
    );
  return (
    <>
      <div className="config-fields">
        <SecretField variable={key.valueEnv} kind="api_key" />
      </div>
      <AdvancedFields pointers={[`${at}/key`]}>
        <InputField pointer={`${at}/key/header`} label={t("configuration.application.keyHeader")} value={key.header} code />
        <InputField pointer={`${at}/key/prefix`} label={t("configuration.application.keyPrefix")} value={key.prefix} code />
        <InputField pointer={`${at}/key/valueEnv`} label={t("configuration.application.keyEnv")} value={key.valueEnv} code />
      </AdvancedFields>
      <div className="config-actions">
        {/* Below the API that has its own button to remove it, this one says what it removes. */}
        <button type="button" className="btn sm ghost" data-remove={`${at}/key`} onClick={click}>
          {t("configuration.application.removeKey")}
        </button>
      </div>
    </>
  );
}

/**
 * An environment of an application: its name, the address of its interface and what its exploration may do, then its
 * named APIs, each with the button that removes it, and the button that adds one; each address with the button that
 * tests it, where addresses are tested.
 *
 * @param props - Where the environment is in the draft, the environment, and what it is called in a removal.
 * @returns The fields.
 */
export function EnvironmentFields({ at, environment, name }: { readonly at: string; readonly environment: Environment; readonly name: string }): ReactNode {
  const apis = environment.apis ?? [];
  return (
    <>
      <div className="config-fields">
        <InputField
          pointer={`${at}/name`}
          label={t("configuration.application.name")}
          value={environment.name}
          hint={t("configuration.application.environmentNameHint")}
        />
        <InputField pointer={`${at}/uiUrl`} label={t("configuration.application.uiUrl")} value={environment.uiUrl} code placeholder="https://" />
        <AddressTest pointer={`${at}/uiUrl`} address={environment.uiUrl} />
        <ChoiceField
          pointer={`${at}/exploration`}
          label={t("configuration.application.exploration")}
          hint={t("configuration.application.explorationHint")}
          value={environment.exploration}
          options={choices(["read-only", "read-write"], (value) => t(`configuration.application.explorations.${value}`))}
          none={t("configuration.application.explorationDefault")}
        />
        <ChoiceField
          pointer={`${at}/leftData`}
          label={t("configuration.application.leftData")}
          hint={t("configuration.application.leftDataHint")}
          value={environment.leftData}
          options={choices(["allowed", "preferably-restored", "restored"], (value) => t(`configuration.application.leftDatas.${value}`))}
          none={t("configuration.application.leftDataDefault")}
        />
      </div>
      <p className="config-note warn">{t("configuration.application.notProduction")}</p>
      <AdvancedFields pointers={[`${at}/allow`, `${at}/resetCommand`, `${at}/resetInstructions`]}>
        <FlagField pointer={`${at}/allow/design`} label={t("configuration.application.allowDesign")} value={environment.allow?.design} />
        <FlagField pointer={`${at}/allow/run`} label={t("configuration.application.allowRun")} value={environment.allow?.run} />
        <InputField
          pointer={`${at}/resetCommand`}
          label={t("configuration.application.resetCommand")}
          value={environment.resetCommand}
          code
          hint={t("configuration.application.environmentResetHint")}
        />
        <TextField
          pointer={`${at}/resetInstructions`}
          label={t("configuration.application.resetInstructions")}
          value={environment.resetInstructions}
          max={MAX_RESET_INSTRUCTIONS}
          hint={t("configuration.application.environmentInstructionsHint")}
        />
      </AdvancedFields>
      {apis.map((api, index) => (
        <div key={index} className="config-item">
          <ItemHead
            title={t("configuration.application.api", { name: nameOf(api.name, index) })}
            pointer={`${at}/apis/${index}`}
            removal={t("configuration.application.removeFrom", { item: t("configuration.application.theApi", { name: nameOf(api.name, index) }), owner: name })}
          />
          <div className="config-fields">
            <InputField pointer={`${at}/apis/${index}/name`} label={t("configuration.application.apiName")} value={api.name} />
            <InputField
              pointer={`${at}/apis/${index}/baseUrl`}
              label={t("configuration.application.baseUrl")}
              value={api.baseUrl}
              code
              placeholder="https://"
            />
            <AddressTest pointer={`${at}/apis/${index}/baseUrl`} address={api.baseUrl} />
          </div>
          <ApiKeyFields at={`${at}/apis/${index}`} api={api} environment={environment.name} />
        </div>
      ))}
      <div className="config-actions">
        <AddButton pointer={`${at}/apis`} item="api">
          {t("configuration.application.addApi")}
        </AddButton>
      </div>
    </>
  );
}

/**
 * An application of a list of the configuration, every field open: what it is, its test accounts and its
 * environments, each with the button that removes it, and the button that removes the application.
 *
 * @param props - The application, and its rank in the list.
 * @returns Its card.
 */
export function ApplicationCard({ application, rank }: { readonly application: ConfiguredApplication; readonly rank: number }): ReactNode {
  const at = `/applications/${rank}`;
  const accounts = application.authentication.accounts ?? [];
  const title = applicationTitle(application, rank);
  return (
    <Card
      title={title}
      hint={application.id === "" ? t("configuration.application.noId") : application.id}
      aside={<RemoveButton pointer={at} label={t("configuration.application.removeApplication", { name: title })} />}
    >
      <div className="config-body">
        <IdentityFields at={at} application={application} />
        <fieldset className="config-group">
          <legend>{t("configuration.application.accounts")}</legend>
          <p className="field-hint">{t("configuration.application.accountsHint")}</p>
          {accounts.map((account, index) => (
            <div key={index} className="config-item">
              <ItemHead
                title={t("configuration.application.account", { name: nameOf(account.name, index) })}
                pointer={`${at}/authentication/accounts/${index}`}
                removal={t("configuration.application.removeFrom", {
                  item: t("configuration.application.theAccount", { name: nameOf(account.name, index) }),
                  owner: title,
                })}
              />
              <AccountFields at={`${at}/authentication/accounts/${index}`} account={account} />
            </div>
          ))}
          <div className="config-actions">
            <AddButton pointer={`${at}/authentication/accounts`} item="account">
              {t("configuration.application.addAccount")}
            </AddButton>
          </div>
        </fieldset>
        {application.environments.map((environment, index) => {
          const name = t("configuration.application.environment", { name: nameOf(environment.name, index) });
          return (
            <fieldset key={index} className="config-group">
              <legend className="sr-only">{t("configuration.application.environment", { name: index + 1 })}</legend>
              <ItemHead
                title={name}
                pointer={`${at}/environments/${index}`}
                removal={t("configuration.application.removeFrom", {
                  item: t("configuration.application.theEnvironment", { name: nameOf(environment.name, index) }),
                  owner: title,
                })}
              />
              <EnvironmentFields
                at={`${at}/environments/${index}`}
                environment={environment}
                name={t("configuration.application.theEnvironment", { name: nameOf(environment.name, index) })}
              />
            </fieldset>
          );
        })}
        <PlaceErrors pointer={`${at}/environments`} />
        <div className="config-actions">
          <AddButton pointer={`${at}/environments`} item="environment">
            {t("configuration.application.addEnvironment")}
          </AddButton>
        </div>
      </div>
    </Card>
  );
}
