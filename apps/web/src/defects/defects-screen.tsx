import { Button, Card, EmptyState as Empty, Filters, Notice, OutcomeIcon, Status, Tabs, type StatusTone } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import { defectMovesFrom, type DefectList, type DefectStage, type DefectStatus, type ListedDefect } from "@open-qa-stack/domain/sessions";
import type { PolledState } from "../api/polled-state.ts";
import { dateText, dayText } from "../i18n/formats.ts";
import { t } from "../i18n/i18n.ts";
import { testHref } from "../tests/tests-paths.ts";
import { testsHref } from "../tests/tests-screen.tsx";
import { campaignHref } from "../campaigns/campaigns-paths.ts";
import { EmptyState } from "../ui/empty-state.tsx";
import { Page } from "../ui/page.tsx";
import { DEFECT_VIEWS, defectsHref, type DefectView } from "./defects-paths.ts";

/** The stages each view holds. */
const IN_VIEW: Readonly<Record<DefectView, readonly DefectStage[]>> = { open: ["open"], to_replay: ["to_replay"], closed: ["replayed", "closed"] };

/** The tone of the badge of each stage. */
const STAGE_TONES: Readonly<Record<DefectStage, StatusTone>> = { open: "ko", to_replay: "warn", replayed: "ok", closed: "neutral" };

/** The tone of the badge of each severity: the more serious, the louder. */
export const SEVERITY_TONES = { S1: "ko", S2: "warn", S3: "info", S4: "neutral" } as const;

/** What the person does of a defect, which a static rendering of the screen has none of. */
export interface DefectsControls {
  readonly change: (id: string, status: DefectStatus) => void;
  /** The defect a change is under way for, when one is. */
  readonly pending?: string;
  /** Why the instance refused the last change, when it did. */
  readonly refusal?: string;
}

/** What the screen of the defects is drawn from. */
export interface DefectsScreenProps {
  /** The name of the project. */
  readonly project: string;
  readonly view: DefectView;
  /** What the instance told of the defects. */
  readonly defects: PolledState<DefectList>;
  readonly controls?: DefectsControls;
  /** The tests that failed the last time they ran, and when the latest execution ran, once the instance told of some. */
  readonly failing?: FailingTests;
}

/** How many tests failed the last time they ran, and when the latest execution ran. */
export interface FailingTests {
  readonly count: number;
  readonly ranAt: string;
}

/** What a view says when it holds no defect, in a card; the open one says how many tests failed, which a defect is reported from, and leads to them. */
function NoDefect({ view, failing }: { readonly view: DefectView; readonly failing: FailingTests | undefined }): ReactNode {
  if (view !== "open" || failing === undefined)
    return (
      <Card>
        <Empty title={t(`defects.empty.${view}`)}>{t(`defects.emptyNote.${view}`)}</Empty>
      </Card>
    );
  return (
    <Card>
      <Empty
        state="failing"
        title={t("defects.emptyFailing", { count: failing.count })}
        actions={
          <Button variant="primary" href={testsHref({ outcome: "failed" })}>
            {t("defects.seeFailing", { count: failing.count })}
          </Button>
        }
      >
        {t("defects.since", { date: dateText(failing.ranAt) })} {t("defects.emptyNote.open")}
      </Empty>
    </Card>
  );
}

/**
 * A defect of the table: its reference, its title over its test and the campaigns it keeps from passing, its
 * severity, where it stands, the day it was reported, and what can be done of it.
 */
function Row({ defect, controls }: { readonly defect: ListedDefect; readonly controls: DefectsControls | undefined }): ReactNode {
  return (
    <tr>
      <td className="defects-reference">{defect.id}</td>
      <td>
        <span className="defects-title">{defect.title}</span>
        <a className="defects-test" href={testHref(defect.test.path)}>
          {defect.test.title}
        </a>
        {defect.blocks?.map(({ id, name }) => (
          <a key={id} className="defects-test" href={campaignHref(id)}>
            {name} · {t("defects.blocks")}
          </a>
        ))}
      </td>
      <td>
        <Status tone={SEVERITY_TONES[defect.severity]}>{t(`defects.severities.${defect.severity}`)}</Status>
      </td>
      <td>
        <Status tone={STAGE_TONES[defect.stage]}>{t(`defects.stages.${defect.stage}`)}</Status>
      </td>
      <td className="defects-opened">{dayText(defect.openedAt)}</td>
      <td className="defects-gestures">
        {defectMovesFrom(defect.status).map((status) => (
          <Button
            key={status}
            size="sm"
            disabled={controls === undefined || controls.pending !== undefined}
            onClick={() => controls?.change(defect.id, status)}
          >
            {t(`defects.gestures.${status}`)}
          </Button>
        ))}
      </td>
    </tr>
  );
}

/**
 * The screen of the defects reported from tests that failed, kept by the instance: those to deal with, those fixed whose
 * test is to run again, and those closed or whose test passed since, each view with how many it holds, as the address
 * keeps it. Until a defect is reported, the views are tabs over a card that says what to do; then a notice tells the
 * tests that failed, over filters and the table. A defect is reported from the card of a test that failed.
 *
 * @param props - The name of the project, the view, what the instance told, and what the gestures do.
 * @returns The screen.
 */
export function DefectsScreen({ project, view, defects, controls, failing }: DefectsScreenProps): ReactNode {
  const title = t("defects.title");
  const crumbs = [{ label: project }, { label: title }];
  if (defects.value === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        <EmptyState title={t("defects.reading")}>
          <span role="status">{defects.unread ?? t("defects.readingNote")}</span>
        </EmptyState>
      </Page>
    );
  const { items, counts } = defects.value;
  const shown = items.filter(({ stage }) => IN_VIEW[view].includes(stage));
  const counted: Readonly<Record<DefectView, number>> = { open: counts.open, to_replay: counts.toReplay, closed: counts.closed };
  const views = DEFECT_VIEWS.map((known) => ({ label: t(`defects.view.${known}`), count: counted[known], href: defectsHref(known), current: known === view }));
  const none = items.length === 0;
  return (
    <Page crumbs={crumbs} title={title} hint={t("defects.lead")} {...(none ? { entity: <Tabs label={t("defects.views")} items={views} /> } : {})}>
      {(defects.unread ?? controls?.refusal) !== undefined && <Notice tone="ko">{controls?.refusal ?? defects.unread}</Notice>}
      {!none && failing !== undefined && (
        <Notice
          tone="ko"
          leading={<OutcomeIcon outcome="failed" />}
          action={
            <a className="defects-failing" href={testsHref({ outcome: "failed" })}>
              {t("defects.seeFailing", { count: failing.count })}
            </a>
          }
        >
          {t("defects.failing", { count: failing.count, date: dateText(failing.ranAt) })}
        </Notice>
      )}
      {!none && <Filters label={t("defects.views")} items={views} />}
      {shown.length === 0 ? (
        <NoDefect view={view} failing={none ? failing : undefined} />
      ) : (
        <Card padding="none">
          <table className="defects-table">
            <thead>
              <tr>
                <th scope="col">{t("defects.columns.reference")}</th>
                <th scope="col">{t("defects.columns.title")}</th>
                <th scope="col">{t("defects.columns.severity")}</th>
                <th scope="col">{t("defects.columns.stage")}</th>
                <th scope="col">{t("defects.columns.opened")}</th>
                <th scope="col">
                  <span className="sr-only">{t("defects.columns.gestures")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((defect) => (
                <Row key={defect.id} defect={defect} controls={controls} />
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </Page>
  );
}
