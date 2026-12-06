import type { ReactNode } from "react";
import { Button, Disclosure, Facts, ListRow, Monogram, Notice, OutcomeBadge } from "@open-qa-stack/ui";
import type { Block } from "@open-qa-stack/domain/sessions";
import { agentHref } from "../agent/agent-paths.ts";
import { applicationCategory, applicationName } from "../applications/application-names.ts";
import { dateText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { journeyHref } from "../journeys/journey-paths.ts";
import { testHref } from "../tests/tests-paths.ts";
import { Code } from "../ui/code.tsx";
import { SidePanel } from "../ui/side-panel.tsx";
import { blocksHref } from "./blocks-paths.ts";

/** How a block last ended, in the tone of it: passed, failed, or not run yet. */
export function BlockState({ block }: { readonly block: Block }): ReactNode {
  if (block.state === undefined) return <span className="small muted">{t("blocks.state.none")}</span>;
  const { result, ranAt } = block.state;
  return (
    <span title={dateText(ranAt)}>
      <OutcomeBadge outcome={result}>{t(`blocks.state.${result}`)}</OutcomeBadge>
    </span>
  );
}

/** How many of the tests and the journeys that use a block the panel lists before folding the others. */
export const FIRST_USES = 3;

/** How many characters of the identifier of a block the panel shows; the whole of it is told to the reader who looks for it. */
const SHORT_ID = 8;

/** The tests and the journeys that use a block: the first ones, then the others folded; a test by its title, over its path, once the catalogue of the tests tells it. */
function Uses({ block, titles }: { readonly block: Block; readonly titles: ReadonlyMap<string, string> }): ReactNode {
  const uses = [...block.usedBy.tests.map((path) => ({ path, test: true })), ...block.usedBy.journeys.map((path) => ({ path, test: false }))];
  const row = ({ path, test }: (typeof uses)[number]): ReactNode => {
    const title = test ? titles.get(path) : undefined;
    return (
      <ListRow
        key={path}
        inset
        href={test ? testHref(path) : journeyHref(path)}
        title={title ?? <span className="mono small">{path}</span>}
        {...(title === undefined ? {} : { description: <span className="mono">{path}</span> })}
      />
    );
  };
  const others = uses.slice(FIRST_USES);
  return (
    <section className="block-part">
      <h3>{t("blocks.panel.usedBy", { tests: block.usedBy.tests.length, journeys: block.usedBy.journeys.length })}</h3>
      {uses.length === 0 ? <p className="small muted">{t("blocks.panel.unused")}</p> : <div className="block-uses">{uses.slice(0, FIRST_USES).map(row)}</div>}
      {others.length > 0 && (
        <Disclosure title={t("blocks.panel.others", { count: others.length })}>
          <div className="block-uses">{others.map(row)}</div>
        </Disclosure>
      )}
    </section>
  );
}

/** What a block takes, each input by its name and its type. */
function Inputs({ block }: { readonly block: Block }): ReactNode {
  if (block.inputs.length === 0) return <span className="small muted">{t("blocks.panel.noInput")}</span>;
  return (
    <span className="block-inputs">
      {block.inputs.map(({ name, type }) => (
        <span key={name} className="mono small">
          {name}: {type}
        </span>
      ))}
    </span>
  );
}

/** The blocks a block needs before it, each leading to its own panel, or none, and where the panel reads them. */
function Requirements({ block }: { readonly block: Block }): ReactNode {
  return (
    <span className="block-inputs">
      {block.requires === undefined && <span className="small">{t("blocks.panel.noRequirement")}</span>}
      {block.requires?.map(({ path, name, title, application, input }) => (
        <span key={`${path}#${name}#${input}`} className="small">
          <a href={blocksHref({ opened: { path, name } })}>{title}</a>{" "}
          <span className="muted">
            ({applicationName(application)}) · {t("blocks.panel.requirement", { input })}
          </span>
        </span>
      ))}
      <span className="small muted">{t("blocks.panel.requiresNote")}</span>
    </span>
  );
}

/**
 * A block in a panel at the right of the table: its title and its identifier, its application and the file it is
 * written in, what it does, then its function, what it takes, the blocks it needs before it, what it gives back, how a
 * test calls it and how it last ended; the steps it goes through, the tests and the journeys that use it, how many of
 * them a change of it runs again, and its code, folded and read only. A change of it is asked of the agent, and made
 * and reviewed as that of a test is.
 *
 * @param props - The block, the title of each test by its path, and the link that closes the panel.
 * @returns The panel.
 */
export function BlockPanel({
  block,
  titles,
  close,
}: {
  readonly block: Block;
  readonly titles: ReadonlyMap<string, string>;
  readonly close: string;
}): ReactNode {
  const runs = block.usedBy.tests.length + block.usedBy.journeys.length;
  const application = applicationName(block.application);
  const request = t("blocks.panel.request", { title: block.title, name: block.name, path: block.path });
  return (
    <SidePanel
      id="block-panel-title"
      title={block.title}
      close={close}
      footer={
        <span className="block-foot">
          <Button href={agentHref(request)}>{t("blocks.panel.ask")}</Button>
        </span>
      }
    >
      {block.id !== undefined && (
        <p className="small muted" title={block.id}>
          {t("blocks.panel.id", { id: block.id.slice(0, SHORT_ID) })}
        </p>
      )}
      <div className="block-of">
        <Monogram
          kind="application"
          category={applicationCategory(block.application)}
          name={application}
          decorative
          {...(block.state === undefined ? {} : { light: block.state.result === "passed" ? ("ok" as const) : ("ko" as const) })}
        />
        <span className="block-of-text">
          <b>{t("blocks.panel.of", { application })}</b>
          <span className="mono small muted">{block.path}</span>
        </span>
      </div>
      {block.description !== undefined && <p>{block.description}</p>}
      <Facts
        items={[
          { term: t("blocks.panel.function"), value: <span className="mono small">{block.name}</span> },
          { term: t("blocks.panel.inputs"), value: <Inputs block={block} /> },
          { term: t("blocks.panel.requires"), value: <Requirements block={block} /> },
          {
            term: t("blocks.panel.output"),
            value:
              block.output === undefined ? (
                <span className="small muted">{t("blocks.panel.noOutput")}</span>
              ) : (
                <span className="mono small">{block.output}</span>
              ),
          },
          {
            term: t("blocks.panel.call"),
            value: (
              <span className="mono small block-signature">
                {block.name}
                {block.signature}
              </span>
            ),
          },
          { term: t("blocks.panel.state"), value: <BlockState block={block} /> },
        ]}
      />
      {block.steps !== undefined && (
        <section className="block-part">
          <h3>{t("blocks.panel.steps", { count: block.steps.length })}</h3>
          <ol className="block-steps">
            {block.steps.map((step, index) => (
              <li key={index} className="small">
                {step}
              </li>
            ))}
          </ol>
        </section>
      )}
      <Uses block={block} titles={titles} />
      {runs > 0 && <Notice tone="warn">{t("blocks.panel.warning", { tests: block.usedBy.tests.length, journeys: block.usedBy.journeys.length })}</Notice>}
      <Disclosure title={t("blocks.panel.code")}>
        <Code lines={block.code.split("\n")} className="block-code-lines" />
      </Disclosure>
    </SidePanel>
  );
}
