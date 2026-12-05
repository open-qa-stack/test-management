import { useState, type ReactNode } from "react";
import { additionRequest, additionSources, type JourneyReading } from "@open-qa-stack/domain/sessions";
import { api } from "../api/instance-api.ts";
import type { ApiError } from "../api/api-error.ts";
import { usePolled } from "../api/use-polled.ts";
import { applicationName } from "../applications/application-names.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { Badge } from "../ui/badge.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { additionOf, blocksMatching, emptyDraft, givenSource, noBlockKey, placedAt, ranksOf, sourceKey, withBlock } from "./addition-draft.ts";

/**
 * The panel that adds a block to a journey: the person picks a block of the catalogue, where it goes, where each of its
 * inputs comes from — what a block before gives back, or the data of the test —, and what to verify after it. The agents
 * are asked to change the journey; the change waits in the review, and the console shows their session.
 *
 * @param props - The journey, and the link that closes the panel.
 * @returns The panel.
 */
export function JourneyAdditionPanel({ journey, close }: { readonly journey: JourneyReading; readonly close: string }): ReactNode {
  const catalog = usePolled(() => api.blocks(), "blocks");
  const [words, setWords] = useState("");
  const [draft, setDraft] = useState(() => emptyDraft(journey));
  const [opening, setOpening] = useState<{ readonly pending: boolean; readonly refusal?: string }>({ pending: false });
  const blocks = catalog.value === undefined ? [] : blocksMatching(catalog.value.items, words);
  const sources = additionSources(journey, draft.position);
  const addition = additionOf(draft);
  const numbered = journey.chain.flatMap((link) => (link.kind === "block" ? [link] : []));
  const add = (): void => {
    // The button is pressed once the addition is whole.
    setOpening({ pending: true });
    api.open({ request: additionRequest(journey, addition!) }).then(
      (session) => window.location.assign(hrefTo(`/agent/sessions/${session.id}`)),
      (error: ApiError) => setOpening({ pending: false, refusal: error.message }),
    );
  };
  const footer = (
    <>
      {opening.refusal !== undefined && (
        <p className="field-error" role="alert">
          {opening.refusal}
        </p>
      )}
      <a className="btn ghost" href={close}>
        {t("journey.add.cancel")}
      </a>
      <button type="button" className="btn primary" disabled={addition === undefined || opening.pending} onClick={add}>
        {t("journey.add.submit")}
      </button>
    </>
  );
  return (
    <SidePanel id="journey-add-title" title={t("journey.add.title")} close={close} footer={footer}>
      <p className="small muted">{t("journey.add.lead")}</p>
      <div className="config-field">
        <label htmlFor="journey-add-search">{t("journey.add.search")}</label>
        <input id="journey-add-search" type="search" value={words} onChange={({ currentTarget }) => setWords(currentTarget.value)} />
      </div>
      <fieldset className="config-radios journey-add-blocks">
        <legend>{t("journey.add.block")}</legend>
        {catalog.value === undefined && <p className="small muted">{catalog.unread ?? t("journey.add.reading")}</p>}
        {catalog.value !== undefined && blocks.length === 0 && <p className="small muted">{t(noBlockKey(catalog.value.items))}</p>}
        {blocks.map((block) => {
          const ranks = ranksOf(journey, block);
          return (
            <label key={`${block.path}#${block.name}`} className="check">
              <input type="radio" name="journey-add-block" checked={draft.block === block} onChange={() => setDraft(withBlock(draft, block))} />
              <span className="check-text">
                <span>
                  <b>{block.title}</b>{" "}
                  <Badge tone="outline" square>
                    {applicationName(block.application)}
                  </Badge>
                </span>
                <span className="field-hint mono">{block.name}</span>
                {ranks.length > 0 && <span className="field-hint">{t("journey.add.already", { ranks: ranks.join(", "), count: ranks.length })}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="config-field">
        <label htmlFor="journey-add-position">{t("journey.add.position")}</label>
        <select
          id="journey-add-position"
          value={draft.position}
          onChange={({ currentTarget }) => setDraft(placedAt(draft, journey, Number(currentTarget.value)))}
        >
          <option value={0}>{t("journey.add.start")}</option>
          {numbered.map(({ number, title }) => (
            <option key={number} value={number}>
              {t("journey.add.after", { number, title })}
            </option>
          ))}
        </select>
      </div>
      {draft.block?.inputs.map(({ name, type }) => {
        const given = draft.sources[name];
        const lost = draft.lost.includes(name);
        return (
          <div className="config-field" key={name}>
            <label htmlFor={`journey-add-input-${name}`}>
              <span className="mono">{name}</span> <span className="muted small mono">{type}</span>
            </label>
            <select
              id={`journey-add-input-${name}`}
              value={given === undefined ? "" : sourceKey(given)}
              aria-invalid={lost}
              onChange={({ currentTarget }) =>
                setDraft(
                  givenSource(
                    draft,
                    name,
                    sources.find((source) => sourceKey(source) === currentTarget.value),
                  ),
                )
              }
            >
              <option value="">{t("journey.add.choose")}</option>
              {sources.map((source) => (
                <option key={sourceKey(source)} value={sourceKey(source)}>
                  {"block" in source
                    ? t("journey.add.fromBlock", { data: source.data, number: source.block })
                    : t("journey.add.fromData", { data: source.data })}
                </option>
              ))}
            </select>
            {lost && <span className="field-error">{t("journey.add.lost")}</span>}
          </div>
        );
      })}
      {draft.block !== undefined && draft.block.inputs.length > 0 && <p className="small muted">{t("journey.add.sourcesNote")}</p>}
      <div className="config-field">
        <label htmlFor="journey-add-check">{t("journey.add.check")}</label>
        <textarea
          id="journey-add-check"
          rows={3}
          value={draft.check}
          placeholder={t("journey.add.checkHint")}
          onChange={({ currentTarget }) => setDraft({ ...draft, check: currentTarget.value })}
        />
      </div>
      <aside className="card journey-alert">
        <b>{t("journey.add.pending")}</b>
        <span className="small muted">{t("journey.add.pendingNote", { path: journey.path })}</span>
      </aside>
    </SidePanel>
  );
}
