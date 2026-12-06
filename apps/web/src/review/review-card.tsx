import { Card, Count, Disclosure, Monogram, Notice, OutcomeBadge, Status, Tag } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { ReplayedTest, TestProposal } from "@open-qa-stack/domain/sessions";
import { applicationName } from "../applications/application-names.ts";
import { ApplicationSwatch } from "../applications/application-swatch.tsx";
import { dateText } from "../i18n/formats.ts";
import { Icon } from "../ui/icon.tsx";
import { t } from "../i18n/i18n.ts";
import { kindName, levelName, statusCount, statusName } from "../i18n/vocabulary.ts";
import { blocksHref } from "../blocks/blocks-paths.ts";
import { reviewHref } from "./review-paths.ts";
import { Code } from "../ui/code.tsx";
import { hrefTo } from "../routing/route.ts";

/** What a person does of the test on the card: validate it, open the panel that sets it aside or the one that asks for its correction, or put it back in review once set aside, while no decision is under way. */
export interface ReviewGestures {
  readonly validate: () => void;
  readonly restore: () => void;
  /** The link to the panel that sets it aside. */
  readonly setAside: string;
  /** The link to the panel that asks for its correction. */
  readonly correct: string;
  /** Whether a decision is under way, which leaves the gestures inactive. */
  readonly pending: boolean;
  /** Why the instance refused the last decision, when it did. */
  readonly refusal?: string;
}

/** Why the instance refused the last decision, when it did. */
function Refusal({ gestures }: { readonly gestures: ReviewGestures | undefined }): ReactNode {
  return (
    gestures?.refusal !== undefined && (
      <p className="review-refusal small" role="alert">
        {gestures.refusal}
      </p>
    )
  );
}

/** The gesture of a test set aside: put it back in review, as it was. */
function Restore({ gestures }: { readonly gestures: ReviewGestures | undefined }): ReactNode {
  const idle = gestures !== undefined && !gestures.pending;
  return (
    <>
      <Refusal gestures={gestures} />
      <div className="review-actions">
        <button type="button" className="btn" disabled={!idle} onClick={gestures?.restore}>
          {t(gestures?.pending === true ? "review.gestures.restoring" : "review.gestures.restore")}
        </button>
      </div>
    </>
  );
}

/** The gestures of a test to review: validate it, ask for its correction, and set it aside, each with its key. */
function Gestures({ gestures, remarks }: { readonly gestures: ReviewGestures | undefined; readonly remarks: number }): ReactNode {
  const idle = gestures !== undefined && !gestures.pending;
  const correct = remarks === 0 ? t("review.gestures.correct") : t("review.gestures.correctRemarks", { count: remarks });
  return (
    <>
      <Refusal gestures={gestures} />
      <div className="review-actions">
        <button
          type="button"
          className="btn primary"
          disabled={!idle}
          aria-keyshortcuts="V"
          title={t("review.gestures.key", { key: "V" })}
          onClick={gestures?.validate}
        >
          <Icon name="check" />
          {t(gestures?.pending === true ? "review.gestures.validating" : "review.gestures.validate")}
        </button>
        {idle ? (
          <a className="btn" href={gestures.correct} aria-keyshortcuts="C" title={t("review.gestures.key", { key: "C" })}>
            {correct}
          </a>
        ) : (
          <button type="button" className="btn" disabled aria-keyshortcuts="C">
            {correct}
          </button>
        )}
        {idle ? (
          <a className="btn review-set-aside-gesture" href={gestures.setAside} aria-keyshortcuts="E" title={t("review.gestures.key", { key: "E" })}>
            {t("review.gestures.setAside")}
          </a>
        ) : (
          <button type="button" className="btn review-set-aside-gesture" disabled aria-keyshortcuts="E">
            {t("review.gestures.setAside")}
          </button>
        )}
      </div>
    </>
  );
}

/** The verdicts a replay counts, in the order its counts read. */
const REPLAY_VERDICTS = ["failed", "blocked", "indeterminate", "skipped", "not_run", "passed"] as const;

/** How the tests that use the blocks an update changed went when they ran again: the counts, then each test, those that did not pass first. */
function Replay({ replayed }: { readonly replayed: readonly ReplayedTest[] }): ReactNode {
  const counts = REPLAY_VERDICTS.flatMap((verdict) => {
    const count = replayed.filter((test) => test.verdict === verdict).length;
    return count === 0 ? [] : [statusCount(verdict, count)];
  });
  const shown = [...replayed.filter((test) => test.verdict !== "passed"), ...replayed.filter((test) => test.verdict === "passed")];
  return (
    <Card title={t("review.replay.title")}>
      <p className="small">
        {t("review.replay.lead", { count: replayed.length })} {counts.join(" · ")}
      </p>
      <ul className="review-replay small">
        {shown.map(({ path, verdict, failedStep }) => (
          <li key={path}>
            <Status tone={verdict === "passed" ? "ok" : "ko"}>{statusName(verdict)}</Status> <span className="mono">{path}</span>
            {failedStep === undefined ? "" : ` — ${failedStep}`}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** What the agents that reviewed a test said, a card a remark, or that they said nothing, or that none reviewed it. */
function Remarks({ proposal }: { readonly proposal: TestProposal }): ReactNode {
  const { remarks } = proposal;
  return (
    <section className="review-remarks" aria-labelledby="review-remarks">
      <h3 id="review-remarks" className="review-remarks-head">
        <Monogram kind="agent" role="reviewer" name={t("review.reviewer")} initials={t("review.reviewerInitial")} size="sm" decorative />
        {remarks.length === 0 ? t("review.remarks") : t("review.remarksBy", { count: remarks.length })}
      </h3>
      {remarks.length === 0 ? (
        <p className="small muted">{t(proposal.reviewed ? "review.noRemark" : "review.notReviewedNote")}</p>
      ) : (
        remarks.map(({ about, where, what, rule }, rank) => (
          <Card key={`${about} ${where} ${what}`}>
            <div className="review-remark">
              <Count value={rank + 1} tone="primary" label={t("review.remarkNumber", { number: rank + 1 })} />
              <div className="review-remark-text">
                <p className="review-remark-about">
                  <b className={about === "coherence" ? "review-remark-coherence" : undefined}>{t(`review.about.${about}`)}</b>
                  <span className="muted">{where}</span>
                </p>
                <p>{what}</p>
                {rule !== undefined && <p className="small muted mono">{rule}</p>}
              </div>
            </div>
          </Card>
        ))
      )}
    </section>
  );
}

/**
 * The card of a test the agents wrote, which a person reads to decide of it: how it went while it was designed and
 * when, what it is, the gestures for a test to review, what it is meant to verify and its steps, what the agents that
 * reviewed it said, then its code, folded. The gestures stay inactive without what makes them.
 *
 * @param props - The test, and what the gestures do.
 * @returns The card.
 */
export function ReviewCard({ proposal, gestures }: { readonly proposal: TestProposal; readonly gestures?: ReviewGestures }): ReactNode {
  const { decision } = proposal;
  const passed = proposal.verdict === "passed";
  return (
    <article className="review-card" aria-labelledby="review-title">
      <header className="review-card-head">
        <div className="review-badges">
          <OutcomeBadge outcome={passed ? "passed" : "failed"}>{t(`review.designVerdict.${passed ? "passed" : "failed"}`)}</OutcomeBadge>
          <span className="small muted">
            {t("review.designedOn", { date: dateText(proposal.designedAt) })} · {t("review.runs", { count: proposal.runs })} ·{" "}
            <span className="mono">
              {proposal.domain} › {proposal.feature}
            </span>
          </span>
          {proposal.update === true && <Status tone="info">{t("review.update")}</Status>}
          {proposal.blocks !== undefined && <Status tone="outline">{t("review.block")}</Status>}
          {proposal.status !== "in_review" && (
            <Status tone={proposal.status === "set_aside" ? "neutral" : "info"}>{t(`review.status.${proposal.status}`)}</Status>
          )}
          {!proposal.reviewed && <Status tone="neutral">{t("review.notReviewed")}</Status>}
        </div>
        <h2 id="review-title">{proposal.title}</h2>
        <div className="review-tags">
          {(proposal.applications ?? [proposal.application]).map((id) => (
            <ApplicationSwatch key={id} id={id} />
          ))}
          <span className="review-dot" aria-hidden="true">
            ·
          </span>
          <Tag>{levelName(proposal.level)}</Tag>
          <Tag>{kindName(proposal.kind)}</Tag>
        </div>
      </header>
      {proposal.status === "in_review" && <Gestures gestures={gestures} remarks={proposal.remarks.length} />}
      {proposal.status === "set_aside" && <Restore gestures={gestures} />}
      {decision?.status === "in_correction" && (
        <Notice tone="info">
          {t("review.correction", { instruction: decision.instruction })}{" "}
          <a href={hrefTo(`/agent/sessions/${decision.session}`)}>
            {t(proposal.status === "in_correction" ? "review.followCorrection" : "review.readCorrection")}
          </a>
        </Notice>
      )}
      {decision?.status === "set_aside" && (
        <Notice tone="info">
          {t(`review.reasons.${decision.reason}`)}
          {decision.coveredBy === undefined ? "" : ` — ${decision.coveredBy}`}
          {decision.note === undefined ? "" : ` · ${decision.note}`}
        </Notice>
      )}
      {proposal.borrowed?.map(({ application, name, proposal: id, title, status }) => (
        <Notice key={`${application}/${name}`} tone="info">
          {t("review.borrowed", { block: `${application}/${name}`, title })} ·{" "}
          {status === "validated" ? t("review.borrowedValidated") : <a href={reviewHref({ view: "new", id })}>{t("review.borrowedWaiting")}</a>}
        </Notice>
      ))}
      <Card>
        <section className="review-part" aria-labelledby="review-why">
          <h3 id="review-why">{t("review.why")}</h3>
          <p>{proposal.intent}</p>
          {proposal.brief !== undefined && <p className="small muted">{t("review.brief", { brief: proposal.brief })}</p>}
          {proposal.blocks?.map(({ path, names, tests }) => (
            <p key={path} className="small">
              {t("review.blockFile", { names: names.join(", "), path })} ·{" "}
              <a href={blocksHref({ opened: { path, name: names[0]! } })}>{t("review.blockFileTests", { count: tests })}</a>
            </p>
          ))}
          <p className="small muted">
            {t("review.sources")} {proposal.sources.map(({ source, item }) => (item === undefined ? source : `${source} — ${item}`)).join(", ")}
          </p>
        </section>
        {proposal.steps.map(({ action, expects }, rank) => (
          <section key={action} className="review-part" aria-label={t("review.step", { number: rank + 1 })}>
            <h3>{t("review.step", { number: rank + 1 })}</h3>
            <p>{action}</p>
            {expects.map((expected) => (
              <p key={expected}>{t("review.expected", { expected })}</p>
            ))}
          </section>
        ))}
      </Card>
      {proposal.replayed !== undefined && <Replay replayed={proposal.replayed} />}
      {proposal.newBlocks !== undefined && (
        <Card title={t("review.newBlocks")}>
          <ul className="review-replay small">
            {proposal.newBlocks.map(({ application, name, title, path, reason }) => (
              <li key={`${application}/${name}`}>
                <Status tone="outline">{t("review.block")}</Status> <b>{title}</b> <span className="mono">{name}</span> · {applicationName(application)} ·{" "}
                <span className="mono muted">{path}</span> — {reason}
              </li>
            ))}
          </ul>
          <p className="small muted">{t("review.newBlocksNote")}</p>
        </Card>
      )}
      <Remarks proposal={proposal} />
      <Disclosure title={t("review.code")} hint={t("review.files", { count: proposal.files.length + (proposal.before === undefined ? 0 : 1) })}>
        <div className="review-files">
          {proposal.before !== undefined && (
            <details className="review-file">
              <summary>
                <span className="mono grow">{proposal.path}</span>
                <span className="review-file-added">{t("review.before")}</span>
              </summary>
              <Code lines={proposal.before.trimEnd().split("\n")} className="review-code-lines" />
            </details>
          )}
          {proposal.files.map(({ path, content, added }) => (
            <details key={path} className="review-file">
              <summary>
                <span className="mono grow">{path}</span>
                <span className="review-file-added">+{added}</span>
              </summary>
              <Code lines={content.trimEnd().split("\n")} className="review-code-lines" />
            </details>
          ))}
        </div>
      </Disclosure>
      <p className="small muted">{proposal.reason}</p>
    </article>
  );
}
