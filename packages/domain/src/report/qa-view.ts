import type { Block } from "../blocks/block.ts";
import { relayOf } from "../blocks/relay-title.ts";
import type { ReportedStatus } from "../test/reported-test.ts";
import { attemptErrors, reportEntries, type JsonAttachment, type JsonResult, type JsonStep } from "./json-report.ts";

/** A capture a test attached during one of its steps, as the reporter keeps it. */
export interface QaCapture {
  /** Its name: the number of its step, as `testInfo.attach` names it in a test the harness writes. */
  readonly name: string;
  readonly contentType: string;
  /** Its file, as the runner wrote it; none for a capture the report holds itself. */
  readonly path?: string;
}

/** What a step of a test of an API exchanged with it, as the test attached it under the number of the step: its last call and the answer. */
export interface QaExchange {
  /** The method of the call, such as `POST`. */
  readonly method: string;
  /** The address it was sent to. */
  readonly url: string;
  /** The status the API answered. */
  readonly status: number;
  /** The body it answered, as JSON parsed; none for an answer without one. */
  readonly body?: unknown;
}

/**
 * What a step is in a test made of blocks: the step of a block the test calls, or the one that checks a relay from
 * one application to another.
 */
export type QaStepRole =
  { readonly kind: "block"; readonly application: string; readonly name: string } | { readonly kind: "relay"; readonly from: string; readonly to: string };

/** The blocks a report is read with: the title of the step each one opens names it. */
export type QaBlock = Pick<Block, "application" | "name" | "title">;

/** A step of a test, as a person reads it: a `test.step` the test calls, with those it holds. */
export interface QaStep {
  /** Its number, from 1, in the order of the report; none for a step another holds. */
  readonly number?: number;
  /** Its title, as the test writes it. */
  readonly title: string;
  readonly state: "passed" | "failed";
  /** How long it took, in milliseconds. */
  readonly duration: number;
  /** The capture the test attached for it; none when it attached none. */
  readonly capture?: QaCapture;
  /** What it exchanged with an API, for a step of a test of an API; it then has no capture. */
  readonly exchange?: QaExchange;
  /** What it is in a test made of blocks, a block or a relay; none for another step. */
  readonly role?: QaStepRole;
  /** The steps it holds, in their order. */
  readonly steps: readonly QaStep[];
}

/** What the reporter tells of a test besides its steps, for the one who looks at the mechanics. */
export interface QaDetails {
  /** The whole message of the error of the test, without colours; none for a test that passed. */
  readonly error?: string;
  readonly stack?: string;
  readonly stdout: readonly string[];
  readonly stderr: readonly string[];
  /** The files the runner kept: its trace, the context of the error, the screenshots it took itself. */
  readonly trace?: string;
  readonly errorContext?: string;
  readonly screenshots: readonly string[];
}

/** A test of a report, read in steps: what it did, where it failed, what it expected and what it found. */
export interface QaView {
  /** The identifier the harness gives it, `<project> › <file>:<line> › … › <title>`. */
  readonly id: string;
  /** The status the reporter gives it; never the verdict of the harness, which this view does not change. */
  readonly status: ReportedStatus;
  /** Its steps, those of its last attempt. */
  readonly steps: readonly QaStep[];
  /** The number of the first step that failed, when one did. */
  readonly failedStep?: number;
  /** What the failed assertion expected and what it received, when its message says both. */
  readonly expected?: string;
  readonly received?: string;
  /** The numbers of the steps the test attached no capture for. */
  readonly uncaptured: readonly number[];
  readonly details: QaDetails;
}

/** The tests of a report read in steps, or why the report cannot be read. */
export type QaViews = { readonly views: readonly QaView[] } | { readonly unavailable: string };

/** The colours the runner writes in its messages. */
const COLOURS = /\u001b\[[0-9;]*m/g;

/**
 * Reads the tests of a JSON of the Playwright reporter in steps, as a person checks a test: the `test.step` it calls,
 * numbered, each with its state, its duration and its capture, where it failed, and what the failed assertion
 * expected and received.
 *
 * @remarks
 * It reads the report alone: no trace, no page, no model. A capture is that of a step when the test attached it under
 * the number of the step, as the tests the harness writes do; the step that failed, with none of its own, takes the
 * capture the runner took at the failure, its `screenshot`; a step with none is told among `uncaptured`. The
 * expected and the received values come from the message of the error when it gives both, as `Expected: …` and
 * `Received: …` lines; otherwise neither is given, and the whole message stays in the details. Steps the test did not
 * reach are not in the report, and are not made up. A step is told as a block when its title is that of a block
 * given, and as a relay when its title is that of the step that checks one.
 *
 * @param json - The text of the report.
 * @param blocks - The blocks of the repository, whose steps are told; none by default.
 * @returns Each test of the report, in its order; or why the report cannot be read, empty or of another form.
 */
export function qaViews(json: string, blocks: readonly QaBlock[] = []): QaViews {
  const entries = reportEntries(json);
  if (entries === undefined) return { unavailable: json.trim() === "" ? "The report is empty." : "The report is no JSON of the Playwright reporter." };
  const roleOf = roles(blocks);
  return { views: entries.map(({ id, test }) => viewOf(id, test.status, test.results.at(-1), roleOf)) };
}

/** Where an attempt of a test failed and why, as its report says it. */
export interface AttemptFailure {
  /** The number of its first step that failed, from 1, when one did. */
  readonly failedStep?: number;
  /** The whole message of its first error, without colours, when it has one. */
  readonly message?: string;
  /** What the failed assertion expected and what it received, when the message says both. */
  readonly expected?: string;
  readonly received?: string;
}

/**
 * Where an attempt of a test failed and why: its first step that failed, the message of its first error, and what the
 * assertion expected and received when the message gives both, as `Expected: …` and `Received: …` lines.
 *
 * @param result - The attempt, as the report holds it; none for a test that made no attempt.
 * @returns What its report says of its failure; nothing of it for an attempt that did not fail.
 */
export function attemptFailure(result: JsonResult | undefined): AttemptFailure {
  const failedStep = (result?.steps ?? []).findIndex((step) => step.error !== undefined) + 1 || undefined;
  const message = result === undefined ? undefined : attemptErrors(result)[0]?.message?.replace(COLOURS, "");
  const expected = message === undefined ? undefined : /^Expected[^:\n]*: (.*)$/m.exec(message)?.[1];
  const received = message === undefined ? undefined : /^Received[^:\n]*: (.*)$/m.exec(message)?.[1];
  return {
    ...(failedStep === undefined ? {} : { failedStep }),
    ...(message === undefined ? {} : { message }),
    ...(expected === undefined || received === undefined ? {} : { expected, received }),
  };
}

/** A test in steps, from its last attempt; none of its steps when it made no attempt. */
function viewOf(id: string, status: ReportedStatus, result: JsonResult | undefined, roleOf: RoleOf): QaView {
  const attachments = result?.attachments ?? [];
  const { failedStep: failed, message, expected, received } = attemptFailure(result);
  // The step that failed, with no capture of its own, shows the page the runner captured at the failure.
  const atFailure = attachments.find((attachment) => attachment.name === "screenshot" && attachment.contentType?.startsWith("image/") === true);
  const steps = (result?.steps ?? []).map((step, at) => stepOf(step, attachments, roleOf, at + 1, at + 1 === failed ? atFailure : undefined));
  const [error] = result === undefined ? [] : attemptErrors(result);
  const kept = (name: string) => attachments.find((attachment) => attachment.name === name)?.path;
  const trace = kept("trace");
  const errorContext = kept("error-context");
  return {
    id,
    status,
    steps,
    ...(failed === undefined ? {} : { failedStep: failed }),
    ...(expected === undefined || received === undefined ? {} : { expected, received }),
    uncaptured: steps.filter((step) => step.capture === undefined).map((step) => step.number!),
    details: {
      ...(message === undefined ? {} : { error: message }),
      ...(error?.stack === undefined ? {} : { stack: error.stack.replace(COLOURS, "") }),
      stdout: outputOf(result?.stdout),
      stderr: outputOf(result?.stderr),
      ...(trace === undefined ? {} : { trace }),
      ...(errorContext === undefined ? {} : { errorContext }),
      screenshots: attachments.flatMap((attachment) => (attachment.name === "screenshot" && attachment.path !== undefined ? [attachment.path] : [])),
    },
  };
}

/**
 * A step, numbered when it is one the test calls, with what it exchanged with an API or the capture attached under its
 * number — or, for want of either, the capture given — and the steps it holds.
 */
function stepOf(step: JsonStep, attachments: readonly JsonAttachment[], roleOf: RoleOf, number?: number, otherwise?: JsonAttachment): QaStep {
  const own = number === undefined ? undefined : attachments.find((attachment) => attachment.name === String(number));
  const exchange = own === undefined ? undefined : exchangeOf(own);
  const attached = exchange === undefined ? (own ?? otherwise) : undefined;
  const role = roleOf(step.title);
  return {
    ...(number === undefined ? {} : { number }),
    title: step.title,
    state: step.error === undefined ? "passed" : "failed",
    duration: step.duration ?? 0,
    ...(exchange === undefined ? {} : { exchange }),
    ...(role === undefined ? {} : { role }),
    ...(attached === undefined
      ? {}
      : {
          capture: {
            name: attached.name,
            contentType: attached.contentType ?? "application/octet-stream",
            ...(attached.path === undefined ? {} : { path: attached.path }),
          },
        }),
    steps: (step.steps ?? []).map((inner) => stepOf(inner, attachments, roleOf)),
  };
}

/** What tells the role of a step from its title. */
type RoleOf = (title: string) => QaStepRole | undefined;

/** The role of a step by its title: a relay by the title of the step that checks one, a block by the title of its step. */
function roles(blocks: readonly QaBlock[]): RoleOf {
  const byTitle = new Map(blocks.map(({ application, name, title }) => [title, { kind: "block" as const, application, name }]));
  return (title) => {
    const relay = relayOf(title);
    return relay === undefined ? byTitle.get(title) : { kind: "relay", ...relay };
  };
}

/** What a test wrote to an output, chunk by chunk. */
function outputOf(chunks: JsonResult["stdout"]): string[] {
  return (chunks ?? []).flatMap((chunk) => {
    const text = typeof chunk === "string" ? chunk : chunk.text;
    return text === undefined ? [] : [text];
  });
}

/** What an attachment of a step tells of an exchange with an API: a JSON the report holds, with a method, an address and a status; none otherwise. */
function exchangeOf(attachment: JsonAttachment): QaExchange | undefined {
  if (attachment.contentType !== "application/json" || attachment.body === undefined) return undefined;
  try {
    const bytes = Uint8Array.from(atob(attachment.body), (sign) => sign.charCodeAt(0));
    const told = JSON.parse(new TextDecoder().decode(bytes)) as Partial<QaExchange>;
    const { method, url, status } = told;
    if (typeof method !== "string" || typeof url !== "string" || typeof status !== "number") return undefined;
    return { method, url, status, ...("body" in told ? { body: told.body } : {}) };
  } catch {
    return undefined;
  }
}
