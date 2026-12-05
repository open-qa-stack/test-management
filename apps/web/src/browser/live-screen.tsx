import type { ChangeEvent, FormEvent, ReactNode } from "react";
import type { RecordedStep, Replay, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { StreamState } from "../api/event-stream.ts";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Icon } from "../ui/icon.tsx";
import { Page } from "../ui/page.tsx";
import { browserHref, forbiddenHref, recordingHref } from "./browser-paths.ts";
import type { ArmedCredential } from "./gesture-capture.ts";
import { RecordedSteps } from "./recorded-steps.tsx";

/** How the console names a credential of a test account. */
function credentialText({ account, field: part }: ArmedCredential): string {
  return t(`browser.live.credentialField.${part}`, { account });
}

/** What separates an account from its field in the value of a choice. */
const SEPARATOR = "\n";

/** The fields of a test account a credential fills. */
const FIELDS = ["username", "password"] as const;

/**
 * What the next click on the page designates its element for: to forbid it the agents, to ask them something of it, or
 * to have the recording expect what it shows.
 */
export type Designating = "forbid" | "ask" | "expect";

/** What the person does on a browser, besides the gestures on its page, which a static rendering of the screen has none of. */
export interface LiveControls {
  readonly goto: (url: string) => void;
  readonly history: (move: "back" | "forward" | "reload") => void;
  readonly record: () => void;
  readonly stop: () => void;
  /** Chooses the credential the next click fills, or none. */
  readonly arm: (credential: ArmedCredential | undefined) => void;
  /** Has the next click designate its element, for what is given, or acts again. */
  readonly designate: (designating: Designating | undefined) => void;
  /** Asks the agents something of the page whole, with no element designated. */
  readonly askPage: () => void;
  readonly close: () => void;
}

/** Where the replay of a recording on a browser is: under way, or what it did, with the recording. */
export type ReplayState = { readonly pending: true } | (Replay & { readonly recording: string });

/** What the replay of a recording did, or that it is under way. */
function ReplayNote({ replay }: { readonly replay: ReplayState }): ReactNode {
  if ("pending" in replay)
    return (
      <p className="browser-state small" role="status">
        {t("browser.live.replay.pending")}
      </p>
    );
  const { of, failure, recording } = replay;
  return failure === undefined ? (
    <p className="browser-state small open" role="status">
      {t("browser.live.replay.done", { of })}
    </p>
  ) : (
    <p className="browser-refusal small" role="alert">
      {t("browser.live.replay.failed", { step: failure.step, of, reason: failure.reason })}{" "}
      <a href={recordingHref(recording, failure)}>{t("browser.live.replay.ask")}</a>
    </p>
  );
}

/** What the screen of a browser open is drawn from. */
export interface LiveScreenProps {
  /** The name of the project. */
  readonly project: string;
  /** The browser, once the instance told it; none while it is read. */
  readonly browser?: SharedBrowser;
  /** Whether the instance has no such browser open. */
  readonly gone?: boolean;
  /** Where the stream of its page is. */
  readonly state: StreamState;
  /** The steps of the recording under way, in order. */
  readonly steps: readonly RecordedStep[];
  /** The test accounts of its application. */
  readonly accounts: readonly string[];
  /** The credential the next click fills, when the person chose one. */
  readonly armed?: ArmedCredential;
  /** Whether a gesture is under way. */
  readonly pending?: boolean;
  /** Why the instance refused the last gesture, when it did. */
  readonly refusal?: string;
  /** What the next click designates its element for, when it does. */
  readonly designating?: Designating;
  /** How many areas the agents are forbidden in its application; none while they are read. */
  readonly forbidden?: number;
  /** The replay of a recording on it, once one started. */
  readonly replay?: ReplayState;
  /** The panel open over the screen, when one is. */
  readonly panel?: ReactNode;
  /** The page, shown live. */
  readonly stage: ReactNode;
  readonly controls?: LiveControls;
}

/** The bar of the browser: its moves in the history, its address, the credentials, its recording, and what closes it. */
function Toolbar({
  browser,
  accounts,
  forbidden,
  controls,
}: {
  readonly browser: SharedBrowser;
  readonly accounts: readonly string[];
  readonly forbidden: number | undefined;
  readonly controls: LiveControls | undefined;
}): ReactNode {
  const go = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    controls?.goto((event.currentTarget.elements.namedItem("address") as HTMLInputElement).value);
  };
  const arm = (event: ChangeEvent<HTMLSelectElement>): void => {
    const [account = "", field] = event.currentTarget.value.split(SEPARATOR);
    event.currentTarget.value = "";
    if (field === "username" || field === "password") controls?.arm({ account, field });
  };
  const off = controls === undefined;
  return (
    <div className="browser-bar">
      {(["back", "forward", "reload"] as const).map((move) => (
        <button key={move} type="button" className="btn sm" disabled={off} onClick={() => controls?.history(move)}>
          {t(`browser.live.${move}`)}
        </button>
      ))}
      <form className="browser-address" onSubmit={go}>
        <input key={browser.page.url} name="address" className="mono" aria-label={t("browser.live.address")} defaultValue={browser.page.url} />
        <button type="submit" className="btn sm" disabled={off}>
          {t("browser.live.go")}
        </button>
      </form>
      {accounts.length > 0 && (
        <select aria-label={t("browser.live.credential")} defaultValue="" disabled={off} onChange={arm}>
          <option value="">{t("browser.live.credential")}</option>
          {accounts.flatMap((account) =>
            FIELDS.map((field) => (
              <option key={[account, field].join(SEPARATOR)} value={[account, field].join(SEPARATOR)}>
                {credentialText({ account, field })}
              </option>
            )),
          )}
        </select>
      )}
      {browser.recording === undefined ? (
        <button type="button" className="btn sm primary" disabled={off} onClick={() => controls?.record()}>
          <Icon name="play" />
          {t("browser.live.record")}
        </button>
      ) : (
        <>
          <button type="button" className="btn sm danger" disabled={off} onClick={() => controls?.stop()}>
            <Icon name="stop" />
            {t("browser.live.stop")}
          </button>
          <button type="button" className="btn sm" disabled={off} onClick={() => controls?.designate("expect")}>
            <Icon name="check" />
            {t("browser.live.expect")}
          </button>
        </>
      )}
      <button type="button" className="btn sm" disabled={off} onClick={() => controls?.designate("ask")}>
        <Icon name="agent" />
        {t("browser.live.ask")}
      </button>
      <button type="button" className="btn sm" disabled={off} onClick={() => controls?.designate("forbid")}>
        <Icon name="shield" />
        {t("browser.live.forbid")}
      </button>
      <a className="btn sm" href={forbiddenHref(browser.id)}>
        {forbidden === undefined ? t("browser.live.forbiddenList") : t("browser.live.forbiddenCount", { count: forbidden })}
      </a>
      <button type="button" className="btn sm" disabled={off} onClick={() => controls?.close()}>
        <Icon name="close" />
        {t("browser.live.close")}
      </button>
    </div>
  );
}

/**
 * The screen of a browser of the instance open: its bar, its page shown live, which the person acts on, and the steps
 * of the recording under way.
 *
 * @param props - What the instance told of the browser, its page, and what the gestures do.
 * @returns The screen.
 */
export function LiveScreen({
  project,
  browser,
  gone,
  state,
  steps,
  accounts,
  armed,
  pending,
  refusal,
  designating,
  forbidden,
  replay,
  panel,
  stage,
  controls,
}: LiveScreenProps): ReactNode {
  const title = browser === undefined ? t("browser.title") : `${browser.application} · ${browser.environment}`;
  const crumbs = [{ label: project }, { label: t("browser.title"), href: browserHref() }, { label: title }];
  if (browser === undefined)
    return (
      <Page crumbs={crumbs} title={title}>
        {gone === true ? (
          <EmptyState title={t("browser.live.gone")} action={<a href={browserHref()}>{t("browser.title")}</a>}>
            {t("browser.live.goneNote")}
          </EmptyState>
        ) : (
          <EmptyState title={t("browser.reading")}>
            <span role="status">{t("browser.readingNote")}</span>
          </EmptyState>
        )}
        {refusal !== undefined && (
          <p className="browser-refusal small" role="alert">
            {refusal}
          </p>
        )}
      </Page>
    );
  const credential = armed === undefined ? undefined : credentialText(armed);
  return (
    <Page crumbs={crumbs} title={title}>
      <Toolbar browser={browser} accounts={accounts} forbidden={forbidden} controls={controls} />
      <p className={`browser-state small ${state}`} role="status">
        {pending === true ? t("browser.live.pending") : t(`browser.live.state.${state}`)}
        {designating !== undefined && (
          <>
            {" "}
            <strong>{t(`browser.live.designating.${designating}`)}</strong>{" "}
            {designating === "ask" && (
              <button type="button" className="btn sm" onClick={() => controls?.askPage()}>
                {t("browser.live.wholePage")}
              </button>
            )}{" "}
            <button type="button" className="btn sm" onClick={() => controls?.designate(undefined)}>
              {t("browser.live.disarm")}
            </button>
          </>
        )}
        {credential !== undefined && (
          <>
            {" "}
            <strong>{t("browser.live.armed", { what: credential })}</strong>{" "}
            <button type="button" className="btn sm" onClick={() => controls?.arm(undefined)}>
              {t("browser.live.disarm")}
            </button>
          </>
        )}
      </p>
      {replay !== undefined && <ReplayNote replay={replay} />}
      {refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {refusal}
        </p>
      )}
      <div className="browser-live">
        <div className="browser-stage">{stage}</div>
        <Card title={t("browser.live.steps")} className="browser-recorded">
          {steps.length === 0 ? (
            <p className="muted small">{browser.recording === undefined ? t("browser.live.noStep") : t("browser.live.pending")}</p>
          ) : (
            <RecordedSteps steps={steps} />
          )}
        </Card>
      </div>
      {panel}
    </Page>
  );
}
