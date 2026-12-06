import { Fragment, useContext, useState, type MouseEventHandler, type ReactNode } from "react";
import { MODEL_ROLES, MODEL_PROVIDERS, type Model, type ModelChoice, type ModelConnectionCheck } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import { EditContext } from "./configuration-edit.ts";
import { CheckField, ChoiceField, InputField, RadioField, SecretField } from "./configuration-fields.tsx";
import type { ConnectionTest } from "./configuration-state.ts";
import { connectionOf, GITHUB_CHOICE, modelChoices, OTHER_CHOICE, sameReach } from "./model-connection.ts";

/** The ways to reach the model, in the order of the list: the GitHub account of the machine, the providers, another server. */
function connections(): readonly { readonly value: string; readonly label: string }[] {
  return [
    { value: GITHUB_CHOICE, label: t("configuration.model.github") },
    ...MODEL_PROVIDERS.map(({ name }) => ({ value: name, label: name })),
    { value: OTHER_CHOICE, label: t("configuration.model.other") },
  ];
}

/** What the card of the model is given. */
export interface ModelCardProps {
  /** The section `model` of the draft. */
  readonly model: Model;
  /** The latest test of the connection, when the person asked for one. */
  readonly connection?: ConnectionTest;
  /** Asks for a test of the connection the draft names. */
  readonly onTest: MouseEventHandler<HTMLButtonElement>;
  /** The fold open as the card is drawn; none by default. */
  readonly fold?: ModelFold;
}

/** The folds of the card under its buttons: a model for each role, or what an expert tunes. */
export type ModelFold = "roles" | "advanced";

/** The pointers each fold holds: an error under one of them opens it, so that no error stays hidden. */
const FOLDS: Readonly<Record<ModelFold, readonly string[]>> = {
  roles: ["/model/roles"],
  advanced: ["/model/apiKeyEnv", "/model/reasoningEffort", "/model/requestTimeoutSeconds", "/model/capabilities"],
};

/**
 * The model the agents call, as a person who is not in IT sets it: they choose how to reach it among cards, test
 * the connection, and pick the model in what it offers. The address and the key are asked only when the
 * connection needs them; a model for each role, and what an expert tunes, open under the buttons beside the test.
 *
 * @param props - The model of the draft, the latest test of its connection, how to ask for one, and the fold open first.
 * @returns Its card.
 */
export function ModelCard({ model, connection, onTest, fold }: ModelCardProps): ReactNode {
  const { errors } = useContext(EditContext);
  const wrong = (which: ModelFold): boolean => errors.some(({ path }) => FOLDS[which].some((pointer) => path === pointer || path.startsWith(`${pointer}/`)));
  const [shown, show] = useState<ModelFold | undefined>(fold);
  const open = shown ?? (wrong("roles") ? "roles" : wrong("advanced") ? "advanced" : undefined);
  const choice = connectionOf(model);
  const test = connection !== undefined && sameReach(connection.model, model) ? connection : undefined;
  const models = modelChoices(test?.check, model.model);
  const chosen = models?.find(({ id }) => id === model.model);
  const toggle = (which: ModelFold) => (): void => show(open === which ? undefined : which);
  return (
    <Card id="config-model" className="config-model" title={t("configuration.model.title")} hint={t("configuration.model.hint")}>
      <div className="config-body config-fields">
        <RadioField pointer="/model/mode" kind="connection" label={t("configuration.model.connection")} value={choice} options={connections()} />
        {model.mode !== "github" && choice === OTHER_CHOICE && (
          <InputField
            pointer="/model/baseUrl"
            label={t("configuration.model.baseUrl")}
            hint={t("configuration.model.baseUrlHint")}
            value={model.baseUrl}
            code
            placeholder="http://localhost:1234/v1"
          />
        )}
        <div className="config-pair">
          {models === undefined ? (
            <InputField pointer="/model/model" label={t("configuration.model.model")} hint={t("configuration.model.modelHint")} value={model.model} code />
          ) : (
            <ChoiceField
              pointer="/model/model"
              label={t("configuration.model.model")}
              value={model.model}
              none={t("configuration.model.pick")}
              options={models.map(({ id, name }) => ({ value: id, label: name === id ? id : `${name} (${id})` }))}
            />
          )}
          {model.mode === "github" ? (
            <p className="config-key">{t("configuration.model.githubNote")}</p>
          ) : (
            <SecretField variable={model.apiKeyEnv} kind="model_key" />
          )}
        </div>
        <div className="config-actions">
          <button
            type="button"
            className="btn primary"
            onClick={onTest}
            disabled={connection !== undefined && connection.check === undefined && connection.failure === undefined}
          >
            {t("configuration.model.test")}
          </button>
          <button type="button" className="btn" aria-expanded={open === "roles"} aria-controls="config-model-roles" onClick={toggle("roles")}>
            {t("configuration.model.roles.open")}
          </button>
          <button type="button" className="btn" aria-expanded={open === "advanced"} aria-controls="config-model-advanced" onClick={toggle("advanced")}>
            {t("configuration.model.advancedOpen")}
          </button>
        </div>
        <TestResult test={test} />
        {open === "roles" && <Roles model={model} models={models} />}
        {open === "advanced" && <Advanced model={model} chosen={chosen} />}
      </div>
    </Card>
  );
}

/** What the latest test found, in plain words: what works, or what to do. */
function TestResult({ test }: { readonly test: ConnectionTest | undefined }): ReactNode {
  if (test === undefined) return null;
  if (test.failure !== undefined)
    return (
      <p className="config-note ko" role="status">
        {t("configuration.model.failed", { reason: test.failure })}
      </p>
    );
  if (test.check === undefined)
    return (
      <p className="small muted" role="status">
        {t("configuration.model.testing")}
      </p>
    );
  return <CheckText check={test.check} />;
}

/** The sentence of a test that was made. */
function CheckText({ check }: { readonly check: ModelConnectionCheck }): ReactNode {
  switch (check.state) {
    case "connected":
      return (
        <p className="config-note ok" role="status">
          {check.account === undefined ? t("configuration.model.connected") : t("configuration.model.connectedAs", { account: check.account })}{" "}
          {check.models === undefined ? t("configuration.model.noList") : t("configuration.model.pickBelow")}
        </p>
      );
    case "signed-out":
      return (
        <p className="config-note warn" role="status">
          {t("configuration.model.signedOut")} <code className="mono">gh auth login</code>
        </p>
      );
    case "no-models":
      return (
        <p className="config-note warn" role="status">
          {t("configuration.model.noModels", { account: check.account })}
        </p>
      );
    case "key-missing":
      return (
        <p className="config-note warn" role="status">
          {t("configuration.model.keyMissing", { variable: check.variable })}
        </p>
      );
    case "key-refused":
      return (
        <p className="config-note ko" role="status">
          {t("configuration.model.keyRefused", { status: check.status })}
        </p>
      );
    case "unreachable":
      return (
        <p className="config-note ko" role="status">
          {t("configuration.model.unreachable", { url: check.url })}
        </p>
      );
  }
}

/** The model of each role, under its button: one of those the connection offers, or its name, or that of every one when it is left empty; and whether it reads images. */
function Roles({ model, models }: { readonly model: Model; readonly models: readonly ModelChoice[] | undefined }): ReactNode {
  return (
    <section id="config-model-roles" className="config-fold" aria-labelledby="config-model-roles-title">
      <h4 id="config-model-roles-title">{t("configuration.model.roles.title")}</h4>
      <p className="small muted">{t("configuration.model.roles.hint")}</p>
      <div className="config-fields">
        {MODEL_ROLES.map((role) => {
          const own = model.roles?.[role];
          const field = { pointer: `/model/roles/${role}`, label: t(`configuration.model.roles.${role}`), value: own?.model, kind: "role" as const };
          const offered = models === undefined ? undefined : modelChoices({ state: "connected", models }, own?.model ?? "");
          return (
            <Fragment key={role}>
              {offered === undefined ? (
                <InputField {...field} placeholder={t("configuration.model.roles.same")} code />
              ) : (
                <ChoiceField
                  {...field}
                  none={t("configuration.model.roles.same")}
                  options={offered.map(({ id, name }) => ({ value: id, label: name === id ? id : `${name} (${id})` }))}
                />
              )}
              {own !== undefined && (
                <CheckField
                  pointer={`/model/roles/${role}/capabilities`}
                  member="vision"
                  label={t("configuration.model.vision")}
                  checked={own.capabilities?.includes("vision") === true}
                />
              )}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

/** What an expert tunes, under its button: the variable of the key, the effort of reasoning, the wait for an answer, and whether the model reads images. */
function Advanced({ model, chosen }: { readonly model: Model; readonly chosen: ModelChoice | undefined }): ReactNode {
  const efforts = chosen?.reasoningEfforts ?? [];
  return (
    <section id="config-model-advanced" className="config-fold" aria-labelledby="config-model-advanced-title">
      <h4 id="config-model-advanced-title">{t("configuration.model.advanced")}</h4>
      <div className="config-fields">
        {model.mode !== "github" && (
          <InputField
            pointer="/model/apiKeyEnv"
            label={t("configuration.model.apiKeyEnv")}
            hint={t("configuration.model.apiKeyEnvHint")}
            value={model.apiKeyEnv}
            code
          />
        )}
        {efforts.length > 0 ? (
          <ChoiceField
            pointer="/model/reasoningEffort"
            label={t("configuration.model.reasoningEffort")}
            value={model.reasoningEffort}
            none={t("configuration.model.byDefault")}
            options={efforts.map((effort) => ({ value: effort, label: effort }))}
          />
        ) : (
          <InputField
            pointer="/model/reasoningEffort"
            label={t("configuration.model.reasoningEffort")}
            hint={t("configuration.model.reasoningEffortHint")}
            value={model.reasoningEffort}
          />
        )}
        {model.mode === "provider-key" && (
          <InputField
            pointer="/model/requestTimeoutSeconds"
            label={t("configuration.model.timeout")}
            value={model.requestTimeoutSeconds}
            numeric
            placeholder="120"
          />
        )}
        <CheckField
          pointer="/model/capabilities"
          member="vision"
          label={t("configuration.model.vision")}
          hint={chosen?.vision === true ? t("configuration.model.visionTold") : t("configuration.model.visionHint")}
          checked={model.capabilities?.includes("vision") === true}
        />
      </div>
    </section>
  );
}
