import { Status, Tag, type StatusTone } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { ChainedBlock, ChainedRelay, InputSource, JourneyReading, LinkPassage, PassedLink } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { ApplicationMark } from "../applications/application-mark.tsx";
import { applicationName } from "../applications/application-names.ts";
import { blocksHref } from "../blocks/blocks-paths.ts";
import { executionHref, executionsHref } from "../executions/executions-paths.ts";
import { clockText, elapsedText, momentText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";
import { TestRelaunch, type RelaunchState } from "../tests/test-relaunch.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { JOURNEY_PATH } from "./journey-paths.ts";
import { journeyEnvironment, journeyVerdict, shownAddresses, type JourneyVerdict, type Reaches } from "./journey-verdict.ts";

/** What runs the journey again, which a static rendering of the screen has none of. */
export interface JourneyControls {
  readonly relaunch: RelaunchState;
  readonly onLaunch: Parameters<typeof TestRelaunch>[0]["onLaunch"];
  /** Asks the instance for the journey again, after it could not answer. */
  readonly retry: () => void;
}

/** What the screen of a journey is drawn from. */
export interface JourneyScreenProps {
  /** The path of the journey, relative to the root of the test repository. */
  readonly path: string;
  /** Its title, as the catalogue of the tests gives it; its path until it does. */
  readonly title?: string;
  /** What the instance told of the journey. */
  readonly journey: PolledState<JourneyReading>;
  /** What the console found of the addresses of its applications. */
  readonly reaches?: Reaches;
  readonly controls?: JourneyControls;
}

/** The tone of each verdict. */
const VERDICT_TONES: Readonly<Record<JourneyVerdict, StatusTone>> = { passed: "ok", failed: "ko", blocked: "warn", not_run: "neutral" };

/** How a block or a relay ended, in a word and a tone; nothing before a first passage. */
function Passage({ passage }: { readonly passage: LinkPassage | undefined }): ReactNode {
  if (passage === undefined) return <span className="small muted">{t("journey.state.none")}</span>;
  const tone = passage.state === "passed" ? "ok" : passage.state === "failed" ? "ko" : "neutral";
  return (
    <>
      {passage.duration !== undefined && <span className="small muted mono">{elapsedText(passage.duration)}</span>}
      <Status tone={tone}>{t(`journey.state.${passage.state}`)}</Status>
    </>
  );
}

/** Where the value of an input comes from: a block before, an object of the data, or a value written in place. */
function sourceText(source: InputSource): string {
  if ("block" in source) return t("journey.fromBlock", { number: source.block });
  return "data" in source ? source.data : source.value;
}

/** The call of a block, as the code of the journey writes it: its name and the names of its inputs. */
function CallLine({ block }: { readonly block: ChainedBlock }): ReactNode {
  return (
    <span className="mono small muted journey-call">
      {block.name}({block.inputs.map(({ name }) => name).join(", ")})
    </span>
  );
}

/**
 * A block of the chain: its number on the line that joins the steps, the mark of its application, its name, which opens
 * it among the blocks, how it ended, its call, then where an input not given by a block comes from, and what it gives back.
 */
function BlockItem({ block }: { readonly block: ChainedBlock & { readonly passage?: LinkPassage } }): ReactNode {
  // An input given by a block before is told among the data the journey passes on; the others say where they come from.
  const written = block.inputs.filter(({ source }) => !("block" in source));
  return (
    <li className="journey-block">
      <span className="journey-number" aria-hidden="true">
        {block.number}
      </span>
      <div className="journey-block-body">
        <div className="journey-block-head">
          <ApplicationMark id={block.application} size="sm" />
          <a href={blocksHref({ opened: { path: block.path, name: block.name } })}>
            <b>{block.title}</b>
          </a>
          <span className="oq-visually-hidden">{applicationName(block.application)}</span>
          <span className="journey-state">
            <Passage passage={block.passage} />
          </span>
        </div>
        <CallLine block={block} />
        {(written.length > 0 || block.outputs.length > 0) && (
          <div className="journey-flows">
            {written.map(({ name, source }) => (
              <span key={name} className="chip mono">
                {name} <span className="muted">← {sourceText(source)}</span>
              </span>
            ))}
            {block.outputs.map((output) => (
              <span key={output} className="chip mono journey-output">
                → {output}
              </span>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

/** A relay between two blocks, on the line that joins them: what it checks, and how it ended. */
function RelayItem({ relay }: { readonly relay: ChainedRelay & { readonly passage?: LinkPassage } }): ReactNode {
  return (
    <li className="journey-relay">
      <span className="small journey-relay-name">
        <Icon name="check" size={12} />
        {t("journey.relay")} · {applicationName(relay.from)} → {applicationName(relay.to)}
      </span>
      <span className="journey-state">
        <Passage passage={relay.passage} />
      </span>
    </li>
  );
}

/** The chain of the journey, as an ordered list: its blocks, and its relays between them. */
function Chain({ chain, applications, path }: { readonly chain: readonly PassedLink[]; readonly applications: number; readonly path: string }): ReactNode {
  const blocks = chain.filter((link) => link.kind === "block").length;
  return (
    <section className="card journey-chain" aria-labelledby="journey-chain-title">
      <div className="journey-chain-head">
        <div className="journey-chain-title">
          <h2 id="journey-chain-title">{t("journey.chain.title")}</h2>
          <span className="small muted">
            {t("journey.chain.blocks", { count: blocks })} · {t("journey.chain.applications", { count: applications })}
          </span>
        </div>
        <span className="small muted">{t("journey.chain.run")}</span>
        <a className="btn sm" href={hrefTo(JOURNEY_PATH, { path, panel: "add" })}>
          <Icon name="plus" size={12} /> {t("journey.addBlock")}
        </a>
      </div>
      {chain.length === 0 ? (
        <p className="small muted">{t("journey.empty")}</p>
      ) : (
        <ol className="journey-links">
          {chain.map((link) =>
            link.kind === "block" ? (
              <BlockItem key={`b${link.number}`} block={link} />
            ) : (
              <RelayItem key={`r${link.after}:${link.from}:${link.to}`} relay={link} />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

/** What the journey passes on: each data, over the block that gives it back, or the data of the test, and the blocks given it. */
function Data({ journey }: { readonly journey: JourneyReading }): ReactNode {
  return (
    <section className="card" aria-labelledby="journey-data-title">
      <h2 className="hd" id="journey-data-title">
        {t("journey.data.title")}
      </h2>
      {journey.data.length === 0 && (
        <div className="row">
          <span className="small muted">{t("journey.data.none")}</span>
        </div>
      )}
      {journey.data.map(({ name, producer, readers }) => (
        <div className="row journey-data" key={`${producer ?? ""}:${name}`}>
          <span className="mono">{name}</span>
          <span className="small muted">
            {producer === undefined ? t("journey.data.dataset") : t("journey.data.producer", { number: producer })} ·{" "}
            {t("journey.data.readers", { count: readers.length, list: readers.join(", ") })}
          </span>
        </div>
      ))}
      <div className="row">
        <span className="small muted">{t("journey.data.note")}</span>
      </div>
    </section>
  );
}

/** The tone and the word of each way the test of a journey ended. */
const PASSAGE_TONES: Readonly<Record<NonNullable<JourneyReading["passage"]>["status"], StatusTone>> = {
  expected: "ok",
  unexpected: "ko",
  flaky: "warn",
  skipped: "neutral",
};

/** The runs of the journey: its latest, which leads to its execution, and the way to all the executions. */
function History({ journey }: { readonly journey: JourneyReading }): ReactNode {
  const { passage } = journey;
  return (
    <section className="card" aria-labelledby="journey-history-title">
      <div className="hd journey-history-head">
        <h2 id="journey-history-title">{t("journey.history")}</h2>
        <a href={executionsHref()}>{t("journey.allRuns")}</a>
      </div>
      {passage === undefined ? (
        <div className="row">
          <span className="small muted">{t("journey.never")}</span>
        </div>
      ) : (
        <a className="row journey-run" href={executionHref(passage.execution)}>
          <Status tone={PASSAGE_TONES[passage.status]}>{t(`journey.passage.${passage.status}`)}</Status>
          <span>{momentText(passage.ranAt)}</span>
          {passage.environment !== undefined && <span className="small muted journey-run-environment">{passage.environment}</span>}
        </a>
      )}
    </section>
  );
}

/** The applications the journey goes through, each with its address on the environment shown and whether it answers. */
function Applications({ journey, reaches }: { readonly journey: JourneyReading; readonly reaches: Reaches }): ReactNode {
  const environment = journeyEnvironment(journey);
  const addresses = shownAddresses(journey);
  return (
    <section className="card" aria-labelledby="journey-applications-title">
      <h2 className="hd" id="journey-applications-title">
        {t("journey.applications.title")}
        {environment !== undefined && <span className="sub"> · {environment}</span>}
      </h2>
      {journey.applications.map(({ id, name }) => {
        const url = addresses.get(id);
        const reach = url === undefined ? undefined : reaches[url];
        return (
          <div className="row journey-application" key={id}>
            <Status tone="outline">{name}</Status>
            <span className="mono small muted grow">{url ?? t("journey.applications.noAddress")}</span>
            {reach !== undefined &&
              (reach.check === undefined ? (
                <span className="small muted">{t("journey.applications.checking")}</span>
              ) : (
                <span title={t("journey.applications.checkedAt", { time: clockText(reach.at) })}>
                  <Status tone={reach.check.state === "answers" ? "ok" : "ko"}>
                    {t(reach.check.state === "answers" ? "journey.applications.reachable" : "journey.applications.unreachable")}
                  </Status>{" "}
                  <span className="small muted">{clockText(reach.at)}</span>
                </span>
              ))}
          </div>
        );
      })}
      <div className="row">
        <span className="small muted">{t("journey.applications.note")}</span>
      </div>
    </section>
  );
}

/** The facts of the journey under its title: its verdict, how many applications it goes through, its latest run, then its path. */
function Facts({ journey, verdict }: { readonly journey: JourneyReading; readonly verdict: JourneyVerdict }): ReactNode {
  const { passage, applications, path } = journey;
  return (
    <>
      <span className="journey-facts">
        <Status tone={VERDICT_TONES[verdict]}>{t(`journey.verdict.${verdict}`)}</Status>
        <Tag>{t("journey.across", { count: applications.length })}</Tag>
        <span aria-hidden="true">·</span>
        <span>{passage === undefined ? t("journey.never") : t("journey.lastRun", { when: momentText(passage.ranAt) })}</span>
      </span>
      <span className="mono small journey-path">{path}</span>
    </>
  );
}

/**
 * The screen of a journey across applications: the blocks it chains, as its code calls them, each with what it is given
 * and what it gives back, the relays checked between applications, and how each ended in its latest passage; what it
 * passes on from a block to another; the applications it goes through, with their addresses and whether they answer. It
 * is run again from here; a block is added to it in a panel, which asks the agents: nothing of the chain is edited here.
 *
 * @param props - The journey, what the console found of its addresses, and what runs it again.
 * @returns The screen.
 */
export function JourneyScreen({ path, title = path, journey, reaches = {}, controls }: JourneyScreenProps): ReactNode {
  const crumbs = [{ label: t("blocks.title"), href: blocksHref() }, { label: t("journey.crumb") }];
  const actions = (
    <>
      <a className="btn" href={hrefTo("/agent", { request: t("journey.askRequest", { path }) })}>
        {t("journey.ask")}
      </a>
      {controls !== undefined && (
        <TestRelaunch state={controls.relaunch} onLaunch={controls.onLaunch} several={{ label: t("journey.run"), note: t("journey.runNote"), icon: "play" }} />
      )}
    </>
  );
  const read = journey.value;
  if (read === undefined)
    return (
      <Page crumbs={crumbs} title={title} actions={actions}>
        <EmptyState
          title={t("journey.reading")}
          action={
            journey.unread !== undefined &&
            controls !== undefined && (
              <button type="button" className="btn" onClick={controls.retry}>
                {t("journey.retry")}
              </button>
            )
          }
        >
          <span role="status">{journey.unread ?? t("journey.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  return (
    <Page crumbs={crumbs} title={title} actions={actions} hint={<Facts journey={read} verdict={journeyVerdict(read, reaches)} />}>
      {journey.unread !== undefined && (
        <p className="small" role="status">
          {journey.unread}
        </p>
      )}
      {read.unreadable === true ? (
        <EmptyState title={t("journey.unreadable")}>
          <span>{t("journey.unreadableNote")}</span>
        </EmptyState>
      ) : (
        <div className="journey-split">
          <Chain chain={read.chain} applications={read.applications.length} path={path} />
          <div className="journey-side">
            <Data journey={read} />
            <History journey={read} />
            <Applications journey={read} reaches={reaches} />
            <aside className="card journey-alert">
              <b>{t("journey.alert.title")}</b>
              <span className="small muted">{t("journey.alert.body")}</span>
            </aside>
          </div>
        </div>
      )}
    </Page>
  );
}
