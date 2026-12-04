import type { MouseEventHandler, ReactNode } from "react";
import {
  DEFAULT_BATCH_TESTS,
  DEFAULT_GUARDRAIL_MINUTES,
  DEFAULT_IDLE_ROUNDS,
  DEFAULT_LANGUAGE,
  DEFAULT_TASK_MINUTES,
  LANGUAGES,
  type OqasConfig,
  type TestLevel,
} from "@open-qa-stack/domain/sessions";
import { LANGUAGE_NAMES, t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import { AdvancedFields, CheckField, ChoiceField, InputField, PlaceErrors, RadioField } from "./configuration-fields.tsx";
import { LEVELS, levelHint, levelName } from "../i18n/vocabulary.ts";
import type { RepositorySyncRun } from "./configuration-state.ts";

/** What the card of the test repository is given. */
interface RepositoryCardProps {
  /** The layout of the draft. */
  readonly repository?: OqasConfig["repository"];
  /** The latest reading of the test repository into the instance, when the person asked for one. */
  readonly sync?: RepositorySyncRun;
  /** Asks for the test repository to be read again. */
  readonly onSync: MouseEventHandler<HTMLButtonElement>;
}

/** The levels a plan is asked for when the configuration names none. */
const DEFAULT_LEVELS: readonly TestLevel[] = ["smoke", "functional", "business"];

/** The languages the configuration may name, each by its own name. */
const LANGUAGE_CHOICES = LANGUAGES.map((language) => ({ value: language, label: LANGUAGE_NAMES[language] }));

/**
 * How far the agents go on their own: autonomous, or bounded for each task and for the batch of tests of a run, and the guardrail
 * of a run.
 *
 * @param props - The autonomy of the draft; autonomous when it names none.
 * @returns Its card.
 */
export function AutonomyCard({
  autonomy = { level: "bounded", task: { maxMinutes: DEFAULT_TASK_MINUTES } },
}: {
  readonly autonomy?: OqasConfig["autonomy"];
}): ReactNode {
  return (
    <Card id="config-autonomy" className="config-autonomy" title={t("configuration.settings.autonomy.title")} hint={t("configuration.settings.autonomy.hint")}>
      <div className="config-body">
        <div className="config-fields">
          <RadioField
            pointer="/autonomy/level"
            kind="level"
            label={t("configuration.settings.autonomy.level")}
            value={autonomy.level}
            options={[
              { value: "bounded", label: t("configuration.settings.bounded"), hint: t("configuration.settings.boundedHint") },
              { value: "autonomous", label: t("configuration.settings.autonomous"), hint: t("configuration.settings.autonomousHint") },
            ]}
          />
        </div>
        {/* The limits are an expert's: the level says how far the agents go, and the defaults hold. */}
        <AdvancedFields pointers={["/autonomy/guardrailMinutes", "/autonomy/task", "/autonomy/batch"]}>
          <InputField
            pointer="/autonomy/guardrailMinutes"
            label={t("configuration.settings.autonomy.guardrail")}
            value={autonomy.guardrailMinutes}
            numeric
            placeholder={String(DEFAULT_GUARDRAIL_MINUTES)}
            hint={t("configuration.settings.autonomy.guardrailHint")}
          />
          {autonomy.level === "bounded" && (
            <>
              <InputField
                pointer="/autonomy/task/maxMinutes"
                label={t("configuration.settings.autonomy.maxMinutes")}
                value={autonomy.task.maxMinutes}
                numeric
              />
              <InputField
                pointer="/autonomy/task/maxIterations"
                label={t("configuration.settings.autonomy.maxIterations")}
                value={autonomy.task.maxIterations}
                numeric
              />
              <InputField
                pointer="/autonomy/task/maxActions"
                label={t("configuration.settings.autonomy.maxActions")}
                value={autonomy.task.maxActions}
                numeric
              />
              <PlaceErrors pointer="/autonomy/task" />
              <InputField
                pointer="/autonomy/batch/maxTests"
                label={t("configuration.settings.autonomy.maxTests")}
                value={autonomy.batch?.maxTests}
                numeric
                placeholder={String(DEFAULT_BATCH_TESTS)}
                hint={t("configuration.settings.autonomy.maxTestsHint")}
              />
              <InputField
                pointer="/autonomy/batch/maxIdleRounds"
                label={t("configuration.settings.autonomy.maxIdleRounds")}
                value={autonomy.batch?.maxIdleRounds}
                numeric
                placeholder={String(DEFAULT_IDLE_ROUNDS)}
                hint={t("configuration.settings.autonomy.maxIdleRoundsHint")}
              />
            </>
          )}
        </AdvancedFields>
      </div>
    </Card>
  );
}

/**
 * The levels of the pyramid of tests a plan is asked for.
 *
 * @param props - The design of the draft.
 * @returns Its card.
 */
export function DesignCard({ design }: { readonly design: OqasConfig["design"] }): ReactNode {
  const levels = design?.levels ?? DEFAULT_LEVELS;
  return (
    <Card id="config-design" className="config-design" title={t("configuration.settings.design.title")} hint={t("configuration.settings.design.hint")}>
      <fieldset className="config-body config-group">
        <legend className="sr-only">{t("configuration.settings.design.legend")}</legend>
        {LEVELS.map((level) => (
          <CheckField
            key={level}
            pointer="/design/levels"
            member={level}
            defaults={DEFAULT_LEVELS}
            label={levelName(level)}
            hint={levelHint(level)}
            checked={levels.includes(level)}
          />
        ))}
        <PlaceErrors pointer="/design/levels" />
      </fieldset>
    </Card>
  );
}

/**
 * The languages of the product: the one it speaks to the person in, the console and the agents alike, and the one
 * of what the tests say.
 *
 * @param props - The configuration of the draft; English where it names none.
 * @returns Its card.
 */
export function LanguageCard({ config }: { readonly config: OqasConfig }): ReactNode {
  return (
    <Card id="config-languages" title={t("configuration.settings.languages.title")} hint={t("configuration.settings.languages.hint")}>
      <div className="config-body config-fields">
        <ChoiceField
          pointer="/language"
          label={t("configuration.settings.languages.language")}
          hint={t("configuration.settings.languages.languageHint")}
          value={config.language ?? DEFAULT_LANGUAGE}
          options={LANGUAGE_CHOICES}
        />
        <ChoiceField
          pointer="/design/testLanguage"
          label={t("configuration.settings.languages.testLanguage")}
          hint={t("configuration.settings.languages.testLanguageHint")}
          value={config.design?.testLanguage ?? DEFAULT_LANGUAGE}
          options={LANGUAGE_CHOICES}
        />
      </div>
    </Card>
  );
}

/**
 * Where the tests and the state go in the test repository, each folder relative to its root, and how to read it again
 * into the instance when the console no longer tells what its files hold.
 *
 * @param props - The layout of the draft, the defaults standing in the fields it leaves out; the latest reading, and how to ask for one.
 * @returns Its card.
 */
export function RepositoryCard({ repository = {}, sync, onSync }: RepositoryCardProps): ReactNode {
  return (
    <Card id="config-repository" title={t("configuration.settings.repository.title")} hint={t("configuration.settings.repository.hint")}>
      <div className="config-body">
        <div className="config-fields">
          <InputField pointer="/repository/appsDir" label={t("configuration.settings.repository.appsDir")} value={repository.appsDir} code placeholder="apps" />
        </div>
        {/* The other folders are an expert's: their defaults hold. */}
        <AdvancedFields
          pointers={["/repository/testsDir", "/repository/blocksDir", "/repository/journeysDir", "/repository/stateDir", "/repository/knowledgeDir"]}
        >
          <InputField
            pointer="/repository/testsDir"
            label={t("configuration.settings.repository.testsDir")}
            value={repository.testsDir}
            code
            placeholder="tests"
          />
          <InputField
            pointer="/repository/blocksDir"
            label={t("configuration.settings.repository.blocksDir")}
            value={repository.blocksDir}
            code
            placeholder="blocks"
          />
          <InputField
            pointer="/repository/journeysDir"
            label={t("configuration.settings.repository.journeysDir")}
            value={repository.journeysDir}
            code
            placeholder="journeys"
          />
          <InputField
            pointer="/repository/stateDir"
            label={t("configuration.settings.repository.stateDir")}
            value={repository.stateDir}
            code
            placeholder=".oqas"
          />
          <InputField
            pointer="/repository/knowledgeDir"
            label={t("configuration.settings.repository.knowledgeDir")}
            value={repository.knowledgeDir}
            code
            placeholder=".oqas/knowledge"
          />
        </AdvancedFields>
        <p className="config-secrets">{t("configuration.screen.secrets")}</p>
        <p className="small muted">{t("configuration.settings.repository.syncHint")}</p>
        <div className="config-actions">
          <button type="button" className="btn" onClick={onSync} disabled={sync !== undefined && sync.report === undefined && sync.failure === undefined}>
            {t("configuration.settings.repository.sync")}
          </button>
        </div>
        <SyncResult sync={sync} />
      </div>
    </Card>
  );
}

/** What the latest reading of the test repository brought, in plain words, or why it could not be made. */
function SyncResult({ sync }: { readonly sync: RepositorySyncRun | undefined }): ReactNode {
  if (sync === undefined) return null;
  if (sync.failure !== undefined)
    return (
      <p className="config-note ko" role="status">
        {t("configuration.settings.repository.syncFailed", { reason: sync.failure })}
      </p>
    );
  if (sync.report === undefined)
    return (
      <p className="small muted" role="status">
        {t("configuration.settings.repository.syncing")}
      </p>
    );
  return (
    <p className="config-note ok" role="status">
      {t("configuration.settings.repository.synced", { ...sync.report })}
    </p>
  );
}
