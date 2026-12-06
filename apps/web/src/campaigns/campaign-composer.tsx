import { Button, Card, FilterSelect, SelectionBar, Tag, Toggles } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { RepositoryTest } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { t } from "../i18n/i18n.ts";
import { levelName } from "../i18n/vocabulary.ts";
import { applicationName } from "../applications/application-names.ts";
import { ApplicationLabel } from "../applications/application-label.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { facetsOf, filteredTests, testKey, type CompositionFilter } from "./campaign-composition.ts";

/** What the composition of a campaign needs: the tests of the repository, what narrows them, what is chosen, and what changes it. */
export interface ComposerProps {
  readonly tests: PolledState<readonly RepositoryTest[]>;
  readonly filter: CompositionFilter;
  /** The keys of the tests chosen, as the person ticked them. */
  readonly chosen: ReadonlySet<string>;
  /** Whether the choice differs from the one the instance keeps. */
  readonly changed: boolean;
  /** Whether the choice is being kept by the instance. */
  readonly saving: boolean;
  readonly onFilter: (filter: CompositionFilter) => void;
  /** Ticks or unticks tests, by their keys. */
  readonly onTick: (keys: readonly string[], ticked: boolean) => void;
  readonly onSave: () => void;
  /** What fixes the tests once chosen, at the end of the bar that keeps the choice. */
  readonly fix?: ReactNode;
}

/** A list to narrow the tests by one criterion, drawn as a filter that names it: every value, or one of those the tests bear. */
function Criterion({
  label,
  every,
  values,
  value,
  onChange,
  name = (option) => option,
}: {
  readonly label: string;
  /** What the filter says while it keeps every value. */
  readonly every: string;
  readonly values: readonly string[];
  readonly value: string | undefined;
  readonly onChange: (value: string | undefined) => void;
  /** What names a value for the person; the value itself when nothing does. */
  readonly name?: (value: string) => string;
}): ReactNode {
  if (values.length === 0) return null;
  return (
    <FilterSelect
      label={label}
      value={value ?? ""}
      onChange={(chosen) => onChange(chosen === "" ? undefined : chosen)}
      choices={[
        { value: "", label: t("campaignComposer.criterion", { label, value: every }) },
        ...values.map((option) => ({ value: option, label: t("campaignComposer.criterion", { label, value: name(option) }) })),
      ]}
    />
  );
}

/** A test of the repository, which the person ticks to choose it: its title, its domain and feature, its level and its applications. */
function TestRow({ test, ticked, onTick }: { readonly test: RepositoryTest; readonly ticked: boolean; readonly onTick: ComposerProps["onTick"] }): ReactNode {
  const where = [test.domain, test.feature].filter((part) => part !== undefined);
  return (
    <label className={ticked ? "campaign-pick ticked" : "campaign-pick"}>
      <input type="checkbox" checked={ticked} onChange={(event) => onTick([testKey(test)], event.currentTarget.checked)} />
      <span className="campaign-pick-text">
        <b title={test.path}>{test.title}</b>
        {where.length > 0 && <span className="campaign-pick-where">{where.join(" · ")}</span>}
      </span>
      <span className="campaign-pick-level">{test.level !== undefined && <Tag>{levelName(test.level)}</Tag>}</span>
      <span className="campaign-pick-applications">
        {test.applications.map((application) => (
          <ApplicationLabel key={application} id={application} />
        ))}
      </span>
    </label>
  );
}

/**
 * The composition of a planned campaign: how many tests are chosen out of those of the repository, the tests narrowed by
 * words, level, domain, application and tag, those shown ticked or unticked at once, each ticked to choose it, then a
 * bar that keeps the choice and fixes the tests.
 */
export function CampaignComposer({ tests, filter, chosen, changed, saving, onFilter, onTick, onSave, fix }: ComposerProps): ReactNode {
  const listed = tests.value;
  if (listed === undefined)
    return (
      <EmptyState title={t("campaignComposer.reading")}>
        <span role="status">{tests.unread ?? t("campaignComposer.readingNote")}</span>
      </EmptyState>
    );
  if (listed.length === 0) return <EmptyState title={t("campaignComposer.none")}>{t("campaignComposer.noneNote")}</EmptyState>;
  const facets = facetsOf(listed);
  const shown = filteredTests(listed, filter, chosen);
  const keys = shown.map(testKey);
  const allTicked = keys.length > 0 && keys.every((key) => chosen.has(key));
  const set = (change: Partial<CompositionFilter>): void => onFilter({ ...filter, ...change });
  return (
    <>
      <Card
        padding="lg"
        title={t("campaignComposer.title")}
        description={t("campaignComposer.note")}
        actions={
          <span className="campaign-composer-count" role="status">
            <b>{t("campaignComposer.chosenCount", { count: chosen.size })}</b> {t("campaignComposer.outOf", { total: listed.length })}
          </span>
        }
      >
        <div className="campaign-composer-filters">
          <input
            className="oq-input campaign-composer-words"
            type="search"
            aria-label={t("campaignComposer.search")}
            value={filter.words}
            placeholder={t("campaignComposer.searchPlaceholder")}
            onChange={(event) => set({ words: event.currentTarget.value })}
          />
          <Criterion
            label={t("campaignComposer.level")}
            every={t("campaignComposer.everyLevel")}
            values={facets.levels}
            name={levelName}
            value={filter.level}
            onChange={(level) => set({ level })}
          />
          <Criterion
            label={t("campaignComposer.domain")}
            every={t("campaignComposer.everyDomain")}
            values={facets.domains}
            value={filter.domain}
            onChange={(domain) => set({ domain })}
          />
          <Criterion
            label={t("campaignComposer.application")}
            every={t("campaignComposer.everyApplication")}
            values={facets.applications}
            name={applicationName}
            value={filter.application}
            onChange={(application) => set({ application })}
          />
          <Criterion
            label={t("campaignComposer.tag")}
            every={t("campaignComposer.everyTag")}
            values={facets.tags}
            value={filter.tag}
            onChange={(tag) => set({ tag })}
          />
          <Toggles
            label={t("campaignComposer.chosenOnly")}
            items={[{ label: t("campaignComposer.chosenOnly"), on: filter.chosenOnly, onToggle: (chosenOnly) => set({ chosenOnly }) }]}
          />
          <span className="campaign-composer-bulk">
            <Button size="sm" disabled={keys.length === 0} onClick={() => onTick(keys, !allTicked)}>
              {allTicked ? t("campaignComposer.untickShown", { count: shown.length }) : t("campaignComposer.tickShown", { count: shown.length })}
            </Button>
          </span>
        </div>
        <div className="campaign-composer-list">
          {shown.length === 0 ? (
            <p className="campaign-composer-empty">{t("campaignComposer.noMatch")}</p>
          ) : (
            shown.map((test) => <TestRow key={testKey(test)} test={test} ticked={chosen.has(testKey(test))} onTick={onTick} />)
          )}
        </div>
      </Card>
      <SelectionBar
        actions={
          <>
            <Button variant="secondary" disabled={!changed || saving} onClick={onSave}>
              {saving ? t("campaignComposer.saving") : t("campaignComposer.save", { count: chosen.size })}
            </Button>
            {fix}
          </>
        }
      >
        {changed ? t("campaignComposer.unsaved") : t("campaignComposer.saved")}
      </SelectionBar>
    </>
  );
}
