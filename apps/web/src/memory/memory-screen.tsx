import { Card, Filters, Icon, SearchField, Status, Tabs, Tag, type StatusTone } from "@open-qa-stack/ui";
import type { ChangeEventHandler, FormEventHandler, MouseEventHandler, ReactNode } from "react";
import type { MemoryItem, MemoryList } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { applicationName } from "../applications/application-names.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { closedOf, FIRST_LINES, MEMORY_TYPES, MEMORY_VIEWS, memoryHref, type MemoryPlace } from "./memory-paths.ts";
import { MemoryPanel } from "./memory-panel.tsx";

/** The tone of the badge of each kind of note an agent files: a trap warns, a rule of the business informs, the others stay neutral. */
const KIND_TONES: Readonly<Record<NonNullable<MemoryItem["filed"]>["kind"], StatusTone>> = {
  pitfall: "warn",
  business_rule: "info",
  test_data: "outline",
  locator: "outline",
  navigation: "outline",
  vocabulary: "outline",
};

/** What the person does in the memory, which a static rendering of the screen has none of. */
export interface MemoryControls {
  /** Adds the instruction, or adjusts the line the panel is open on, from the form of the panel. */
  readonly save: FormEventHandler<HTMLFormElement>;
  /** Whether a change is under way. */
  readonly pending: boolean;
  /** Why the instance refused the last change, when it did. */
  readonly refusal?: string;
  /** Narrows the view to the lines that hold the words typed. */
  readonly search: ChangeEventHandler<HTMLInputElement>;
  /** Sets the line the button names aside, or takes it back. */
  readonly toggle: MouseEventHandler<HTMLButtonElement>;
}

/** What the screen of the memory is drawn from. */
export interface MemoryScreenProps {
  /** The name of the project. */
  readonly project: string;
  readonly place: MemoryPlace;
  /** What the instance told of the memory. */
  readonly memory: PolledState<MemoryList>;
  readonly controls?: MemoryControls;
}

/** Where a line applies: the application or the project and the work, for a line a person gave. */
function scopeOf(item: MemoryItem): string {
  const where = item.application === undefined ? t("memory.project") : applicationName(item.application);
  return [where, t(`memory.targets.${item.target}`)].join(" · ");
}

/**
 * A line of the memory, as a card: its type and where it applies — the domain and the kind of note an agent filed it
 * under —, the link that adjusts it and the button that sets it aside or takes it back, what it says, then who wrote it and when.
 */
function Line({ item, place, controls }: { readonly item: MemoryItem; readonly place: MemoryPlace; readonly controls?: MemoryControls }): ReactNode {
  return (
    <div role="listitem">
      <Card>
        <span className="memory-card-head">
          <Tag>{t(`memory.types.${item.type}`)}</Tag>
          {item.filed === undefined ? (
            <span className="memory-scope">{scopeOf(item)}</span>
          ) : (
            <>
              <span className="memory-scope">{item.filed.domain}</span>
              <Status tone={KIND_TONES[item.filed.kind]}>{t(`memory.kinds.${item.filed.kind}`)}</Status>
            </>
          )}
          <span className="memory-card-actions">
            <a className="btn sm" href={memoryHref({ ...place, panel: item.id })} aria-label={t("memory.adjustNamed", { text: item.text })}>
              {t("memory.adjust")}
            </a>
            <button
              type="button"
              className="btn ghost sm"
              value={item.id}
              aria-label={t(item.active ? "memory.setAsideNamed" : "memory.restoreNamed", { text: item.text })}
              {...(controls === undefined ? { disabled: true } : { disabled: controls.pending, onClick: controls.toggle })}
            >
              {t(item.active ? "memory.setAside" : "memory.restore")}
            </button>
          </span>
        </span>
        <p className="memory-text">{item.text}</p>
        <span className="memory-card-foot">
          <Icon name="note" size={12} />
          {item.filed === undefined ? dateText(item.at) : t("memory.notedBy", { date: dateText(item.at) })}
        </span>
      </Card>
    </div>
  );
}

/**
 * The screen of the memory of the agents: what they keep in mind before each task — the instructions the people of the
 * project gave them, and what they noted themselves — view by view and narrowed to a type, with the panel that adds an
 * instruction and the one that adjusts a line.
 *
 * @param props - The name of the project, where the memory stands, what the instance told, and what the gestures do.
 * @returns The screen.
 */
export function MemoryScreen({ project, place, memory, controls }: MemoryScreenProps): ReactNode {
  const title = t("memory.title");
  const crumbs = [{ label: project }, { label: title }];
  if (memory.value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("memory.reading")}>
          <span role="status">{memory.unread ?? t("memory.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  const { items, counts } = memory.value;
  const words = place.search?.toLowerCase();
  const inView = items.filter((item) => item.active === (place.view === "active") && (words === undefined || item.text.toLowerCase().includes(words)));
  const shown = inView.filter((item) => place.type === undefined || item.type === place.type);
  const counted = { active: counts.active, inactive: counts.inactive };
  const close = memoryHref(closedOf(place));
  const adjusted = items.find(({ id }) => id === place.panel);
  const panel = place.panel === "add" || adjusted !== undefined;
  return (
    <Page
      crumbs={crumbs}
      title={title}
      hint={t("memory.lead")}
      tabs={
        <Tabs
          label={t("memory.views")}
          items={MEMORY_VIEWS.map((view) => ({
            label: t(`memory.view.${view}`),
            count: counted[view],
            href: memoryHref({
              view,
              ...(place.type === undefined ? {} : { type: place.type }),
              ...(place.search === undefined ? {} : { search: place.search }),
            }),
            current: view === place.view,
          }))}
        />
      }
      invite={
        <a className="btn primary" href={memoryHref({ ...place, panel: "add" })}>
          {t("memory.add")}
        </a>
      }
    >
      {memory.unread !== undefined && (
        <p className="memory-refusal small" role="alert">
          {memory.unread}
        </p>
      )}
      {!panel && controls?.refusal !== undefined && (
        <p className="memory-refusal small" role="alert">
          {controls.refusal}
        </p>
      )}
      <div className="memory-filters">
        <SearchField label={t("memory.search")} defaultValue={place.search ?? ""} {...(controls === undefined ? {} : { onChange: controls.search })} />
        <Filters
          label={t("memory.typeFilter")}
          items={[undefined, ...MEMORY_TYPES].map((type) => {
            const count = inView.filter((item) => item.type === type).length;
            return {
              label: type === undefined ? t("memory.allTypes") : t(`memory.typesPlural.${type}`),
              href: memoryHref({ view: place.view, ...(type === undefined ? {} : { type }), ...(place.search === undefined ? {} : { search: place.search }) }),
              current: type === place.type,
              ...(type === undefined || count === 0 ? {} : { count }),
            };
          })}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState title={t(`memory.empty.${place.view}`)}>{t("memory.emptyNote")}</EmptyState>
      ) : (
        <div className="memory-lines" role="list" aria-label={t(`memory.view.${place.view}`)}>
          {(place.all === true ? shown : shown.slice(0, FIRST_LINES)).map((item) => (
            <Line key={item.id} item={item} place={place} {...(controls === undefined ? {} : { controls })} />
          ))}
        </div>
      )}
      {place.all !== true && shown.length > FIRST_LINES && (
        <a className="btn memory-more" href={memoryHref({ ...place, all: true })}>
          {t("memory.more", { count: shown.length - FIRST_LINES })}
        </a>
      )}
      {panel && (
        <MemoryPanel
          {...(adjusted === undefined ? {} : { item: adjusted })}
          close={close}
          pending={controls?.pending ?? false}
          {...(controls === undefined ? {} : { onSubmit: controls.save })}
          {...(controls?.refusal === undefined ? {} : { refusal: controls.refusal })}
        />
      )}
    </Page>
  );
}
