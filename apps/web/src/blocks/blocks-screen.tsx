import { Card, Filters, IconTile, Status, Steps, Table, type TableColumn } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import type { Block, BlockAnomaly, BlockCatalog, BlockInReview, RepositoryTest } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { applicationName } from "../applications/application-names.ts";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { HOME_PATH } from "../shell/navigation.ts";
import { momentText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { reviewHref } from "../review/review-paths.ts";
import { hrefTo } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { BlockPanel, BlockState } from "./block-panel.tsx";
import { blocksHref, type BlocksFilter } from "./blocks-paths.ts";

/** What narrows the blocks, which a static rendering of the screen has none of. */
export interface BlocksControls {
  /** Narrows the blocks to the words of the search form. */
  readonly search: FormEventHandler<HTMLFormElement>;
}

/** What the screen of the blocks is drawn from. */
export interface BlocksScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** What the address keeps: the application, the words searched and the block opened. */
  readonly filter: BlocksFilter;
  /** What the instance told of the catalogue of the blocks. */
  readonly catalog: PolledState<BlockCatalog>;
  /** The tests of the repository, which name those that use a block; none while the instance has not told them. */
  readonly tests?: readonly RepositoryTest[];
  /** The blocks the tests to review create or change; none while the instance has not told them. */
  readonly review?: readonly BlockInReview[];
  readonly controls?: BlocksControls;
}

/** What a block takes and gives back, in a line: `(name, type) → output`. */
export function flowOf(block: Block): string {
  return `(${block.inputs.map(({ name }) => name).join(", ")}) → ${block.output ?? "void"}`;
}

/** Whether a block holds every word of a search, in its title, its name, its application, its inputs or its output, case aside. */
function matches(block: Block, search: string): boolean {
  const text = [block.title, block.name, block.application, applicationName(block.application), flowOf(block), ...block.inputs.map(({ type }) => type)]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/** A block as the first cell of a table tells it: its tile, its title, its name under it, and what says more. */
function BlockName({ title, name, note }: { readonly title: string; readonly name: string; readonly note?: string }): ReactNode {
  return (
    <span className="blocks-name">
      <IconTile name="collections" />
      <span className="blocks-name-text">
        <b>{title}</b>
        <span className="mono small muted">{name}</span>
        {note !== undefined && <span className="small muted">{note}</span>}
      </span>
    </span>
  );
}

/** The columns of the table of the blocks, in the language of the console. */
const columns = (): readonly TableColumn[] => [
  { label: t("blocks.columns.block") },
  { label: t("blocks.columns.application"), fit: true },
  { label: t("blocks.columns.flow"), fit: true },
  { label: t("blocks.columns.uses"), fit: true },
  { label: t("blocks.columns.state"), fit: true },
];

/** The blocks the tests to review create or change, each with the test that proposes it, in the review. */
function Review({ review }: { readonly review: readonly BlockInReview[] }): ReactNode {
  if (review.length === 0) return <EmptyState title={t("blocks.review.none")}>{t("blocks.review.noneNote")}</EmptyState>;
  return (
    <>
      <p className="small muted">{t("blocks.review.lead")}</p>
      <Table
        label={t("blocks.review.view")}
        columns={columns().filter((_, rank) => rank === 0 || rank === 1 || rank === 4)}
        lines={review.map(({ application, name, path, title, change, proposal }) => ({
          key: `${proposal.id}:${path}:${name}`,
          href: reviewHref({ view: change === "new" ? "new" : "updates", id: proposal.id }),
          cells: [
            <BlockName key="block" title={title ?? name} name={name} note={t("blocks.review.proposal", { title: proposal.title })} />,
            <ApplicationSwatch key="application" id={application} />,
            <Status key="state" tone={change === "new" ? "ai" : "warn"}>
              {t(`blocks.review.${change}`)}
            </Status>,
          ],
        }))}
      />
    </>
  );
}

/** What the catalogue keeps apart from the blocks, each with where and why. */
function Anomalies({ anomalies }: { readonly anomalies: readonly BlockAnomaly[] }): ReactNode {
  if (anomalies.length === 0) return null;
  return (
    <Card title={t("blocks.anomalies.title")}>
      <ul className="blocks-anomalies">
        {anomalies.map((anomaly) => (
          <li key={`${anomaly.kind}:${anomaly.path}:${"name" in anomaly ? anomaly.name : ""}`} className="small">
            <span className="mono">{"name" in anomaly ? `${anomaly.path} › ${anomaly.name}` : anomaly.path}</span> — {t(`blocks.anomalies.${anomaly.kind}`)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * The screen of the blocks of the test repository: the business actions the tests compose, which the agents look for
 * before writing one. A view per application, each with how many it holds, a view of the blocks the tests to review
 * create or change, and a search, which the address keeps;
 * a table of the blocks — each with what it takes and gives back, how many tests and journeys use it, and how it last
 * ended —, when the files were last read, and the block chosen in a panel. What the catalogue keeps apart is listed under it. A new block is asked of
 * the agent, or made of a navigation recorded on a browser.
 *
 * @param props - The name of the project, what the address keeps, what the instance told of the blocks and of the tests, and what narrows the blocks.
 * @returns The screen.
 */
export function BlocksScreen({ project, filter, catalog, tests = [], review = [], controls }: BlocksScreenProps): ReactNode {
  const title = t("blocks.title");
  const crumbs = [{ label: project }, { label: title }];
  const actions = (
    <a className="btn primary" href={hrefTo(HOME_PATH)}>
      {t("blocks.new")}
    </a>
  );
  if (catalog.value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("blocks.reading")}>
          <span role="status">{catalog.unread ?? t("blocks.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  const { items, anomalies, readAt } = catalog.value;
  const applications = [...new Set(items.map((block) => block.application))].sort((one, other) => one.localeCompare(other));
  const inView = items.filter((block) => filter.application === undefined || block.application === filter.application);
  const shown = inView.filter((block) => matches(block, filter.search ?? ""));
  const opened = items.find((block) => block.path === filter.opened?.path && block.name === filter.opened.name);
  const reviewing = filter.review === true;
  const views: readonly { readonly key: string | undefined; readonly label: string; readonly count: number }[] = [
    { key: undefined, label: t("blocks.all"), count: items.length },
    ...applications.map((id) => ({ key: id, label: applicationName(id), count: items.filter((block) => block.application === id).length })),
  ];
  const pending = new Set(review.filter(({ change }) => change === "update").map(({ path, name }) => `${path}#${name}`));
  return (
    <Page crumbs={crumbs} title={title} hint={t("blocks.lead")} actions={actions}>
      {catalog.unread !== undefined && (
        <p className="blocks-unread small" role="alert">
          {catalog.unread}
        </p>
      )}
      <div className="blocks-toolbar">
        {(items.length > 0 || review.length > 0) && (
          <Filters
            label={t("blocks.views")}
            items={[
              ...views.map(({ key, label, count }) => ({
                label,
                count,
                href: blocksHref({ application: key, search: filter.search }),
                current: !reviewing && key === filter.application,
              })),
              ...(review.length === 0
                ? []
                : [{ label: t("blocks.review.view"), count: review.length, href: blocksHref({ review: true }), current: reviewing }]),
            ]}
          />
        )}
        {items.length > 0 && !reviewing && (
          <form className="blocks-search" role="search" onSubmit={controls?.search}>
            <input type="search" name="q" defaultValue={filter.search} aria-label={t("blocks.search")} placeholder={t("blocks.search")} />
          </form>
        )}
        {readAt !== undefined && <p className="blocks-read small muted">{t("blocks.readAt", { moment: momentText(readAt) })}</p>}
      </div>
      {reviewing ? (
        <Review review={review} />
      ) : items.length === 0 ? (
        <EmptyState title={t("blocks.none")}>{t("blocks.noneNote")}</EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState title={t("blocks.noMatch")}>
          <a href={blocksHref({ application: filter.application })}>{t("blocks.clear")}</a>
        </EmptyState>
      ) : (
        <Table
          label={title}
          columns={columns()}
          lines={shown.map((block) => {
            const at = { path: block.path, name: block.name };
            return {
              key: `${block.path}:${block.name}`,
              href: blocksHref({ ...filter, opened: at }),
              current: filter.opened?.path === at.path && filter.opened.name === at.name,
              cells: [
                <BlockName key="block" title={block.title} name={block.name} />,
                <ApplicationSwatch key="application" id={block.application} />,
                <span key="flow" className="mono small">
                  {flowOf(block)}
                </span>,
                t("blocks.uses", { count: block.usedBy.tests.length + block.usedBy.journeys.length }),
                <span key="state" className="blocks-state">
                  <BlockState block={block} />
                  {pending.has(`${block.path}#${block.name}`) && <Status tone="warn">{t("blocks.review.badge")}</Status>}
                </span>,
              ],
            };
          })}
        />
      )}
      {!reviewing && (
        <Steps
          direction="cards"
          label={t("blocks.explained.label")}
          steps={(["once", "first", "reviewed"] as const).map((key) => ({
            title: t(`blocks.explained.${key}.title`),
            description: t(`blocks.explained.${key}.text`),
            state: "todo",
          }))}
        />
      )}
      <Anomalies anomalies={anomalies} />
      {opened !== undefined && (
        <BlockPanel
          block={opened}
          titles={new Map(tests.map(({ path, title }) => [path, title]))}
          close={blocksHref({ application: filter.application, search: filter.search })}
        />
      )}
    </Page>
  );
}
