import { Status } from "@open-qa-stack/ui";
import type { FormEventHandler, ReactNode } from "react";
import type { Block, BlockAnomaly, BlockCatalog, BlockInReview, RepositoryTest } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { applicationName } from "../applications/application-names.ts";
import { HOME_PATH } from "../shell/navigation.ts";
import { dateText, momentText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { reviewHref } from "../review/review-paths.ts";
import { hrefTo } from "../routing/route.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { BlockPanel } from "./block-panel.tsx";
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

/** How a block last ended, in the tone of it: passed, failed, or not run yet. */
function State({ block }: { readonly block: Block }): ReactNode {
  if (block.state === undefined) return <span className="small muted">{t("blocks.state.none")}</span>;
  const { result, ranAt } = block.state;
  return (
    <span title={dateText(ranAt)}>
      <Status tone={result === "passed" ? "ok" : "ko"}>{t(`blocks.state.${result}`)}</Status>
    </span>
  );
}

/** A block of the table, which opens it in the panel; the one opened is marked. */
function Row({ block, filter, pending }: { readonly block: Block; readonly filter: BlocksFilter; readonly pending: boolean }): ReactNode {
  const opened = filter.opened?.path === block.path && filter.opened.name === block.name;
  const uses = block.usedBy.tests.length + block.usedBy.journeys.length;
  return (
    <tr className={opened ? "on" : undefined}>
      <td>
        <a href={blocksHref({ ...filter, opened: { path: block.path, name: block.name } })} aria-current={opened ? "true" : undefined}>
          <b>{block.title}</b>
        </a>{" "}
        <span className="mono small muted">{block.name}</span>
      </td>
      <td>{applicationName(block.application)}</td>
      <td className="mono small">{flowOf(block)}</td>
      <td className="blocks-uses">{t("blocks.uses", { count: uses })}</td>
      <td>
        <State block={block} />
        {pending && (
          <>
            {" "}
            <Status tone="warn">{t("blocks.review.badge")}</Status>
          </>
        )}
      </td>
    </tr>
  );
}

/** The blocks the tests to review create or change, each with the test that proposes it, in the review. */
function Review({ review }: { readonly review: readonly BlockInReview[] }): ReactNode {
  if (review.length === 0) return <EmptyState title={t("blocks.review.none")}>{t("blocks.review.noneNote")}</EmptyState>;
  return (
    <>
      <p className="small muted">{t("blocks.review.lead")}</p>
      <div className="card blocks-table">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("blocks.columns.block")}</th>
              <th scope="col">{t("blocks.columns.application")}</th>
              <th scope="col">{t("blocks.columns.state")}</th>
            </tr>
          </thead>
          <tbody>
            {review.map(({ application, name, path, title, change, proposal }) => (
              <tr key={`${proposal.id}:${path}:${name}`}>
                <td>
                  <b>{title ?? name}</b> <span className="mono small muted">{name}</span>
                  <br />
                  <a className="small" href={reviewHref({ view: change === "new" ? "new" : "updates", id: proposal.id })}>
                    {t("blocks.review.proposal", { title: proposal.title })}
                  </a>
                </td>
                <td>{applicationName(application)}</td>
                <td>
                  <Status tone={change === "new" ? "ai" : "warn"}>{t(`blocks.review.${change}`)}</Status>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** What the catalogue keeps apart from the blocks, each with where and why. */
function Anomalies({ anomalies }: { readonly anomalies: readonly BlockAnomaly[] }): ReactNode {
  if (anomalies.length === 0) return null;
  return (
    <section className="card blocks-anomalies" aria-label={t("blocks.anomalies.title")}>
      <h2>{t("blocks.anomalies.title")}</h2>
      <ul>
        {anomalies.map((anomaly) => (
          <li key={`${anomaly.kind}:${anomaly.path}:${"name" in anomaly ? anomaly.name : ""}`} className="small">
            <span className="mono">{"name" in anomaly ? `${anomaly.path} › ${anomaly.name}` : anomaly.path}</span> — {t(`blocks.anomalies.${anomaly.kind}`)}
          </li>
        ))}
      </ul>
    </section>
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
      {readAt !== undefined && <p className="small muted">{t("blocks.readAt", { moment: momentText(readAt) })}</p>}
      {(items.length > 0 || review.length > 0) && (
        <div className="blocks-toolbar">
          <nav className="blocks-views" aria-label={t("blocks.views")}>
            {views.map(({ key, label, count }) => {
              const on = !reviewing && key === filter.application;
              return (
                <a
                  key={key ?? ""}
                  className={on ? "chip on" : "chip"}
                  href={blocksHref({ application: key, search: filter.search })}
                  aria-current={on ? "page" : undefined}
                >
                  {label} <span className="muted">{count}</span>
                </a>
              );
            })}
            {review.length > 0 && (
              <a className={reviewing ? "chip on" : "chip"} href={blocksHref({ review: true })} aria-current={reviewing ? "page" : undefined}>
                {t("blocks.review.view")} <span className="muted">{review.length}</span>
              </a>
            )}
          </nav>
          {!reviewing && (
            <form className="blocks-search" role="search" onSubmit={controls?.search}>
              <input type="search" name="q" defaultValue={filter.search} aria-label={t("blocks.search")} placeholder={t("blocks.search")} />
            </form>
          )}
        </div>
      )}
      {reviewing ? (
        <Review review={review} />
      ) : items.length === 0 ? (
        <EmptyState title={t("blocks.none")}>{t("blocks.noneNote")}</EmptyState>
      ) : (
        <>
          {shown.length === 0 ? (
            <EmptyState title={t("blocks.noMatch")}>
              <a href={blocksHref({ application: filter.application })}>{t("blocks.clear")}</a>
            </EmptyState>
          ) : (
            <div className="card blocks-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t("blocks.columns.block")}</th>
                    <th scope="col">{t("blocks.columns.application")}</th>
                    <th scope="col">{t("blocks.columns.flow")}</th>
                    <th scope="col" className="blocks-uses">
                      {t("blocks.columns.uses")}
                    </th>
                    <th scope="col">{t("blocks.columns.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((block) => (
                    <Row key={`${block.path}:${block.name}`} block={block} filter={filter} pending={pending.has(`${block.path}#${block.name}`)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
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
