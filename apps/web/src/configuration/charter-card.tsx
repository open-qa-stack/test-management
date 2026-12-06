import { Status } from "@open-qa-stack/ui";
import { useContext, type ReactNode } from "react";
import type { CharterRuleView, OqasConfig } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { withPanel, type Route } from "../routing/route.ts";
import { Card } from "../ui/card.tsx";
import { Icon } from "../ui/icon.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { EditContext } from "./configuration-edit.ts";
import { AddButton, InputField, RemoveButton, TextField } from "./configuration-fields.tsx";

/** The rules of the default charter, as the instance gave them: none yet while it answers, or why it could not. */
export type ReadRules = readonly CharterRuleView[] | "failed" | undefined;

/** Longest statement or reason of a rule the team writes, in characters. */
const MAX_RULE_TEXT = 1000;

/** What the card of the charter is drawn from. */
export interface CharterCardProps {
  /** What the draft says of the charter. */
  readonly charter: OqasConfig["charter"];
  /** The rules of the default charter, as the instance gave them. */
  readonly rules: ReadRules;
  /** Where the console is, which tells the rule whose panel is open. */
  readonly route: Route;
  /** What saves, or drops, what the person did in the panel. */
  readonly footer: ReactNode;
}

/** A row of the card: a rule, what it says, how it stands, and the panel it opens. */
function RuleRow({
  route,
  panel,
  id,
  statement,
  badge,
}: {
  readonly route: Route;
  readonly panel: string;
  readonly id: string;
  readonly statement: string;
  readonly badge: ReactNode;
}): ReactNode {
  return (
    <a className="row agent-row" href={withPanel(route, panel)} aria-label={t("configuration.application.editPart", { name: id })}>
      <code>{id}</code>
      <span className="grow small">{statement}</span>
      {badge}
      <span className="agent-row-go" aria-hidden="true">
        <Icon name="chevron" size={16} />
      </span>
    </a>
  );
}

/** The panel of a rule of the default charter: what it says and why, and whether the team sets it aside, with why. */
function DefaultRulePanel({
  rule,
  charter,
  route,
  footer,
}: {
  readonly rule: CharterRuleView;
  readonly charter: OqasConfig["charter"];
  readonly route: Route;
  readonly footer: ReactNode;
}): ReactNode {
  const { click } = useContext(EditContext);
  const disabled = charter?.disable ?? [];
  const at = disabled.findIndex(({ rule: id }) => id === rule.id);
  return (
    <SidePanel key={rule.id} id="charter-panel-title" title={rule.id} close={withPanel(route)} footer={footer}>
      <p>{rule.statement}</p>
      <p className="field-hint">{rule.rationale}</p>
      <p className="small">
        <a href={rule.source} target="_blank" rel="noreferrer">
          {t("configuration.charter.source")}
        </a>
      </p>
      {at === -1 ? (
        <div className="config-actions">
          <button
            type="button"
            className="btn"
            data-set="/charter/disable"
            data-value={JSON.stringify([...disabled, { rule: rule.id, reason: "" }])}
            onClick={click}
          >
            {t("configuration.charter.disable")}
          </button>
        </div>
      ) : (
        <>
          <TextField
            pointer={`/charter/disable/${at}/reason`}
            label={t("configuration.charter.reason")}
            hint={t("configuration.charter.reasonHint")}
            value={disabled[at]!.reason}
            max={MAX_RULE_TEXT}
          />
          <div className="config-actions">
            <RemoveButton pointer={`/charter/disable/${at}`} label={t("configuration.charter.enable")} closes />
          </div>
        </>
      )}
    </SidePanel>
  );
}

/** The panel of a rule the team adds: its identifier, what it asks, and why. */
function AddedRulePanel({
  at,
  charter,
  route,
  footer,
}: {
  readonly at: number;
  readonly charter: OqasConfig["charter"];
  readonly route: Route;
  readonly footer: ReactNode;
}): ReactNode {
  const rule = charter?.add?.[at];
  if (rule === undefined) return null;
  const pointer = `/charter/add/${at}`;
  return (
    <SidePanel
      key={`added-${at}`}
      id="charter-panel-title"
      title={rule.id === "" ? t("configuration.charter.newRule") : rule.id}
      close={withPanel(route)}
      footer={footer}
    >
      <InputField pointer={`${pointer}/id`} label={t("configuration.charter.id")} hint={t("configuration.charter.idHint")} value={rule.id} code />
      <TextField pointer={`${pointer}/statement`} label={t("configuration.charter.statement")} value={rule.statement} max={MAX_RULE_TEXT} />
      <TextField pointer={`${pointer}/reason`} label={t("configuration.charter.why")} value={rule.reason} max={MAX_RULE_TEXT} />
      <div className="config-actions">
        <RemoveButton pointer={pointer} label={t("configuration.charter.remove")} closes />
      </div>
    </SidePanel>
  );
}

/**
 * The test charter: the rules the designer and the reviewer apply to every test — those of the harness, each kept or set
 * aside with why, and those the team adds — and the panel of the rule the route opens.
 *
 * @param props - The charter of the draft, the rules of the harness, the route and the foot of the panel.
 * @returns The card.
 */
export function CharterCard({ charter, rules, route, footer }: CharterCardProps): ReactNode {
  const panel = route.query["panel"] ?? "";
  const added = charter?.add ?? [];
  const disabled = new Set((charter?.disable ?? []).map(({ rule }) => rule));
  const listed = Array.isArray(rules) ? rules : [];
  const opened = listed.find(({ id }) => panel === `rule:${id}`);
  const openedAdded = panel.startsWith("added-rule:") ? Number(panel.slice("added-rule:".length)) : undefined;
  return (
    <Card id="config-charter" title={t("configuration.charter.title")} hint={t("configuration.charter.hint", { count: listed.length })}>
      {rules === "failed" && <p className="config-note ko">{t("configuration.charter.failed")}</p>}
      {rules === undefined && <p className="small muted">{t("configuration.charter.reading")}</p>}
      {listed.map((rule) => (
        <RuleRow
          key={rule.id}
          route={route}
          panel={`rule:${rule.id}`}
          id={rule.id}
          statement={rule.statement}
          badge={
            disabled.has(rule.id) ? (
              <Status tone="warn">{t("configuration.charter.disabled")}</Status>
            ) : (
              <Status tone="ok">{t("configuration.charter.applied")}</Status>
            )
          }
        />
      ))}
      {added.map((rule, at) => (
        <RuleRow
          key={`added-${at}`}
          route={route}
          panel={`added-rule:${at}`}
          id={rule.id === "" ? t("configuration.charter.newRule") : rule.id}
          statement={rule.statement}
          badge={<Status tone="info">{t("configuration.charter.team")}</Status>}
        />
      ))}
      <div className="config-actions">
        <AddButton pointer="/charter/add" item="charterRule" panel={`added-rule:${added.length}`}>
          {t("configuration.charter.add")}
        </AddButton>
      </div>
      {opened !== undefined && <DefaultRulePanel rule={opened} charter={charter} route={route} footer={footer} />}
      {openedAdded !== undefined && <AddedRulePanel at={openedAdded} charter={charter} route={route} footer={footer} />}
    </Card>
  );
}
