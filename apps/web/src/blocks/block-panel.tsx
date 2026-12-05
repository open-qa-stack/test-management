import type { ReactNode } from "react";
import { journeyHref } from "../journeys/journey-paths.ts";
import { blocksHref } from "./blocks-paths.ts";
import type { Block } from "@open-qa-stack/domain/sessions";
import { applicationName } from "../applications/application-names.ts";
import { t } from "../i18n/i18n.ts";
import { testHref } from "../tests/tests-paths.ts";
import { Code } from "../ui/code.tsx";
import { SidePanel } from "../ui/side-panel.tsx";

/** How many of the tests and the journeys that use a block the panel lists before folding the others. */
export const FIRST_USES = 3;

/** The tests and the journeys that use a block: the first ones, then the others folded; a test by its title, over its path, once the catalogue of the tests tells it. */
function Uses({ block, titles }: { readonly block: Block; readonly titles: ReadonlyMap<string, string> }): ReactNode {
  const uses = [...block.usedBy.tests.map((path) => ({ path, test: true })), ...block.usedBy.journeys.map((path) => ({ path, test: false }))];
  const item = ({ path, test }: (typeof uses)[number]): ReactNode => {
    const title = test ? titles.get(path) : undefined;
    return (
      <li key={path} className={title === undefined ? "mono small" : "small"}>
        <a href={test ? testHref(path) : journeyHref(path)}>{title ?? path}</a>
        {title !== undefined && <span className="mono muted block-use-path">{path}</span>}
      </li>
    );
  };
  const others = uses.slice(FIRST_USES);
  return (
    <section className="block-part">
      <h3>{t("blocks.panel.usedBy", { tests: block.usedBy.tests.length, journeys: block.usedBy.journeys.length })}</h3>
      {uses.length === 0 ? <p className="small muted">{t("blocks.panel.unused")}</p> : <ul className="block-uses">{uses.slice(0, FIRST_USES).map(item)}</ul>}
      {others.length > 0 && (
        <details className="block-others">
          <summary className="small">{t("blocks.panel.others", { count: others.length })}</summary>
          <ul className="block-uses">{others.map(item)}</ul>
        </details>
      )}
    </section>
  );
}

/**
 * A block in a panel at the right of the table: its title and its application, where it is written, its identifier, what it does,
 * what it takes, the blocks it needs before it, and what it gives back, the steps it goes through, how a test calls it, the tests and the journeys that use it, how many of them a
 * change of it runs again, and its code, folded and read only: a change of it is made and reviewed as that of a test is.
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
  return (
    <SidePanel id="block-panel-title" title={block.title} close={close}>
      <p className="small muted">{t("blocks.panel.where", { application: applicationName(block.application), path: block.path })}</p>
      {block.id !== undefined && <p className="small muted">{t("blocks.panel.id", { id: block.id })}</p>}
      {block.description !== undefined && <p>{block.description}</p>}
      <section className="block-part">
        <h3>{t("blocks.panel.inputs")}</h3>
        {block.inputs.length === 0 ? (
          <p className="small muted">{t("blocks.panel.noInput")}</p>
        ) : (
          <ul className="block-inputs">
            {block.inputs.map(({ name, type }) => (
              <li key={name} className="mono small">
                <b>{name}</b>: {type}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="block-part">
        <h3>{t("blocks.panel.requires")}</h3>
        {block.requires === undefined ? (
          <p className="small muted">{t("blocks.panel.noRequirement")}</p>
        ) : (
          <ul className="block-uses">
            {block.requires.map(({ path, name, title, application, input }) => (
              <li key={`${path}#${name}#${input}`} className="small">
                <a href={blocksHref({ opened: { path, name } })}>{title}</a>{" "}
                <span className="muted">
                  ({applicationName(application)}) · {t("blocks.panel.requirement", { input })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">{t("blocks.panel.requiresNote")}</p>
      </section>
      <section className="block-part">
        <h3>{t("blocks.panel.output")}</h3>
        <p className={block.output === undefined ? "small muted" : "mono small"}>{block.output ?? t("blocks.panel.noOutput")}</p>
      </section>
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
      <section className="block-part">
        <h3>{t("blocks.panel.call")}</h3>
        <p className="mono small block-signature">
          {block.name}
          {block.signature}
        </p>
      </section>
      <Uses block={block} titles={titles} />
      {runs > 0 && (
        <p className="block-warning small" role="note">
          {t("blocks.panel.warning", { tests: block.usedBy.tests.length, journeys: block.usedBy.journeys.length })}
        </p>
      )}
      <details className="config-advanced block-code">
        <summary>{t("blocks.panel.code")}</summary>
        <Code lines={block.code.split("\n")} className="block-code-lines" />
      </details>
    </SidePanel>
  );
}
