import type { ReactNode } from "react";
import type { OqasConfig, RepositoryState } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { AgentsMark } from "../shell/agents-mark.tsx";
import { ApplicationCard } from "./application-card.tsx";
import { EditContext, NEW_ITEMS } from "./configuration-edit.ts";
import { AddButton, PlaceErrors } from "./configuration-fields.tsx";
import { ErrorSummary, type ConfigurationControls } from "./configuration-screen.tsx";
import { shownErrors, type ConfigurationState } from "./configuration-state.ts";
import { AddSourceButtons, FIRST_KINDS, KnowledgeCard } from "./knowledge-card.tsx";
import { ModelCard } from "./model-card.tsx";

/** The steps of the setting up, in their order. */
export const FIRST_USE_STEPS = ["welcome", "applications", "knowledge", "model", "summary"] as const;

/** A step of the setting up. */
export type FirstUseStep = (typeof FIRST_USE_STEPS)[number];

/** The first draft of a configuration: one application to describe, no knowledge yet, the GitHub account of the machine. */
export const FIRST_DRAFT: OqasConfig = {
  formatVersion: 1,
  applications: [NEW_ITEMS.application as unknown as OqasConfig["applications"][number]],
  knowledge: [],
  model: { mode: "github", model: "" },
};

/** What the setting up is given. */
export interface FirstUseProps {
  readonly state: ConfigurationState;
  readonly controls: ConfigurationControls;
  /** The step the person is at. */
  readonly step: FirstUseStep;
  /** Goes back to the step before. */
  readonly onBack: () => void;
  /** Goes on to the step after. */
  readonly onNext: () => void;
}

/**
 * Sets up an instance that has no configuration yet, for a person who is not in IT, on a page of its own without the
 * navigation of the console: a welcome, the applications to test, what the agents may read, the model, then a summary
 * that writes the configuration and makes a Playwright project of the test repository. The steps are told over the
 * card of the one the person is at. Each step reuses the cards of the configuration, and the instance checks the draft
 * as it changes: nothing is written before the last step.
 *
 * @param props - The state of the configuration, what the person does, and the step they are at.
 * @returns The step the person is at.
 */
export function FirstUse({ state, controls, step, onBack, onNext }: FirstUseProps): ReactNode {
  const draft = state.draft!;
  const title = t(`firstUse.${step}.title`);
  const at = FIRST_USE_STEPS.indexOf(step);
  return (
    <div className="first-use">
      <div className="first-use-brand">
        <AgentsMark busy={0} told />
        <span>
          <b>Open QA Stack</b>
          <span className="muted">{t("firstUse.brand")}</span>
        </span>
      </div>
      <ol className="first-use-steps" aria-label={t("firstUse.steps")}>
        {FIRST_USE_STEPS.map((one, rank) => (
          <li key={one} className={rank <= at ? "done" : undefined} aria-current={one === step ? "step" : undefined}>
            {`${rank + 1}. ${t(`firstUse.${one}.short`)}`}
          </li>
        ))}
      </ol>
      <section className="first-use-card" aria-labelledby="first-use-title">
        <h1 id="first-use-title" tabIndex={-1}>
          {title}
        </h1>
        <p className="first-use-lead">{t(`firstUse.${step}.lead`)}</p>
        {step === "welcome" && <p className="small muted">{t("firstUse.welcome.otherFolder")}</p>}
        {state.refusal !== undefined && (
          <p className="config-note ko" role="alert">
            {state.refusal.text}
          </p>
        )}
        {/* What is left to correct is told before anything is written; each field says it beside itself before. */}
        {step === "summary" && <ErrorSummary errors={state.errors} draft={draft} />}
        <EditContext.Provider
          value={{
            change: controls.change,
            click: controls.click,
            errors: shownErrors(state),
            draft,
            values: state.values,
            checkAddress: controls.checkAddress,
            ...(state.addressChecks === undefined ? {} : { addressChecks: state.addressChecks }),
          }}
        >
          {step === "applications" && (
            <div className="config-section">
              <PlaceErrors pointer="/applications" />
              {draft.applications.map((application, rank) => (
                <ApplicationCard key={rank} application={application} rank={rank} />
              ))}
              <div className="config-actions">
                <AddButton pointer="/applications" item="application">
                  {t("configuration.screen.addApplication")}
                </AddButton>
              </div>
            </div>
          )}
          {step === "knowledge" && (
            <div className="config-section">
              {draft.knowledge.map((source, rank) => (
                <KnowledgeCard
                  key={rank}
                  source={source}
                  rank={rank}
                  applications={draft.applications}
                  onCheck={controls.checkSource}
                  {...(state.sourceChecks?.[rank] === undefined ? {} : { test: state.sourceChecks[rank] })}
                />
              ))}
              <AddSourceButtons kinds={FIRST_KINDS} />
            </div>
          )}
          {step === "model" && (
            <div className="config-section">
              <ModelCard model={draft.model} onTest={controls.testModel} {...(state.connection === undefined ? {} : { connection: state.connection })} />
            </div>
          )}
        </EditContext.Provider>
        {step === "summary" && <Summary draft={draft} repository={state.repository} />}
      </section>
      <div className="first-use-actions">
        {step !== "welcome" && (
          <button type="button" className="btn" onClick={onBack}>
            {t("firstUse.back")}
          </button>
        )}
        {step === "welcome" ? (
          <button type="button" className="btn primary" onClick={onNext}>
            {t("firstUse.start")}
          </button>
        ) : step === "summary" ? (
          <button type="button" className="btn primary" onClick={controls.setUp} disabled={state.saving}>
            {state.saving ? t("firstUse.creating") : t("firstUse.create")}
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={onNext}>
            {t("firstUse.next")}
          </button>
        )}
      </div>
      <p className="first-use-note small muted">
        {t("firstUse.unwritten")}
        {state.repository !== undefined && (
          <>
            {" "}
            {t("firstUse.welcome.folder")} <code className="mono">{state.repository.folder}</code>.
          </>
        )}
      </p>
    </div>
  );
}

/** What the setting up will write and do, said before it does. */
function Summary({ draft, repository }: { readonly draft: OqasConfig; readonly repository: RepositoryState | undefined }): ReactNode {
  const named = draft.applications.map(({ name, id }) => name || id || t("firstUse.summary.unnamed"));
  return (
    <ul className="first-use-summary">
      <li>{t("firstUse.summary.applications", { count: named.length, names: named.join(", ") })}</li>
      <li>
        {t("firstUse.summary.knowledge", { count: draft.knowledge.length })}
        {draft.knowledge.length > 0 && ` ${t("firstUse.summary.mapping")}`}
      </li>
      <li>
        {draft.model.mode === "github"
          ? t("firstUse.summary.github", { model: draft.model.model })
          : t("firstUse.summary.provider", { model: draft.model.model })}
      </li>
      <li>{repository?.git === "none" ? t("firstUse.summary.newRepository") : t("firstUse.summary.existingRepository")}</li>
    </ul>
  );
}
