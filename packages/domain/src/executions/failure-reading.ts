import { isRecord } from "../json.ts";
import type { ExecutionResult } from "./execution.ts";

/**
 * What the analyst reads a failed test as: an application that went back on what it did, a test that fails now and
 * then, data the test needs and does not find, a service the application depends on that did not answer, or a change
 * of the application someone wanted, which the test must follow.
 */
export const FAILURE_QUALIFICATIONS = ["probable_regression", "flaky_test", "missing_data", "external_dependency", "intended_change"] as const;

/** What the analyst reads a failed test as. */
export type FailureQualification = (typeof FAILURE_QUALIFICATIONS)[number];

/**
 * What a source of a reading points at: the failure the report gives, the history of the test, a line of code, a source
 * of the knowledge of the project, a commit, or the screenshot the runner took as the test failed.
 */
export const READING_SOURCE_KINDS = ["failure", "history", "code", "knowledge", "commit", "screenshot"] as const;

/** What a source of a reading points at. */
export type ReadingSourceKind = (typeof READING_SOURCE_KINDS)[number];

/** Something one can check that a reading rests on: its kind, and what it is, such as a file and a line, or the verdicts of the last runs. */
export interface ReadingSource {
  readonly kind: ReadingSourceKind;
  readonly reference: string;
}

/** The longest text of a reading, in characters: a diagnosis, not a report. */
export const MAX_READING_TEXT = 600;

/** The longest reference of a source, in characters. */
export const MAX_SOURCE_REFERENCE = 300;

/** The most sources a reading gives. */
export const MAX_READING_SOURCES = 5;

/** The longest cause several failed tests share, in characters. */
export const MAX_READING_CAUSE = 120;

/**
 * What the analyst read of a failed test: a diagnosis, never a fact. It changes nothing of the verdict of the test, and
 * a person who qualifies the failure later takes its place without removing it.
 */
export interface FailureReading {
  readonly qualification: FailureQualification;
  /** How sure the analyst is, from 0 to 1. */
  readonly confidence: number;
  /** What it rests on, one at least. */
  readonly sources: readonly ReadingSource[];
  /** Why, in a few sentences. */
  readonly text: string;
  /** The cause it shares with the other failed tests of the execution that give the same, when several fail for one reason. */
  readonly cause?: string;
}

/** Why a failed test has no reading: the analysis stopped, the model did not answer, or what it answered was refused. */
export interface UnavailableReading {
  readonly unavailable: string;
}

/** What a failed test of an execution was read as, or why it was not. */
export type ResultReading = FailureReading | UnavailableReading;

/** What was read of a test of an execution: the test, by its path, its titles and its project, and the reading. */
export interface ExecutionReading extends Pick<ExecutionResult, "path" | "title" | "project"> {
  readonly reading: ResultReading;
}

/** The longest comment a person gives with a qualification, in characters. */
export const MAX_QUALIFICATION_COMMENT = 600;

/** What a person qualified a failure as: what the analyst read, confirmed, or another qualification, with why when they said it. */
export interface HumanQualification {
  readonly qualification: FailureQualification;
  /** Why, in their words, when they said it. */
  readonly comment?: string;
  /** When, as an ISO 8601 date. */
  readonly at: string;
}

/** What a person asks to qualify: a failed test of an execution, by its path and its title, as what, and why. */
export interface QualificationDraft extends Pick<ExecutionResult, "path" | "title"> {
  readonly qualification: FailureQualification;
  readonly comment?: string;
}

/** A text that is no empty string once trimmed, as the given one trimmed, when it is no longer than a bound. */
function textOf(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.trim() !== "" && value.trim().length <= max ? value.trim() : undefined;
}

/** Reads a source of a reading; `undefined` when it is none. */
function sourceOf(value: unknown): ReadingSource | undefined {
  if (!isRecord(value)) return undefined;
  const kind = READING_SOURCE_KINDS.find((known) => known === value["kind"]);
  const reference = textOf(value["reference"], MAX_SOURCE_REFERENCE);
  return kind === undefined || reference === undefined ? undefined : { kind, reference };
}

/**
 * Reads a reading as the analyst gives it: a qualification it knows, a confidence from 0 to 1, a source at least, and a
 * text; a cause when it shares one.
 *
 * @param value - `{ qualification, confidence, sources: [{ kind, reference }], text, cause? }`.
 * @returns The reading, its texts trimmed; or why it is refused, in a sentence that says what to give.
 */
export function failureReadingOf(value: unknown): FailureReading | string {
  if (!isRecord(value)) return 'A reading is { "qualification", "confidence", "sources", "text", "cause"? }.';
  const qualification = FAILURE_QUALIFICATIONS.find((known) => known === value["qualification"]);
  if (qualification === undefined) return `The qualification of a reading is one of ${FAILURE_QUALIFICATIONS.join(", ")}.`;
  const confidence = value["confidence"];
  if (typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)
    return "The confidence of a reading is a number from 0 to 1.";
  const given = Array.isArray(value["sources"]) ? value["sources"] : [];
  const sources = given.map(sourceOf);
  if (sources.length === 0 || sources.length > MAX_READING_SOURCES || sources.some((source) => source === undefined))
    return `A reading rests on 1 to ${MAX_READING_SOURCES} sources, each { "kind": one of ${READING_SOURCE_KINDS.join(", ")}, "reference": 1 to ${MAX_SOURCE_REFERENCE} characters }: no reading without a source.`;
  const text = textOf(value["text"], MAX_READING_TEXT);
  if (text === undefined) return `The text of a reading is 1 to ${MAX_READING_TEXT} characters.`;
  if (value["cause"] === undefined) return { qualification, confidence, sources: sources as ReadingSource[], text };
  const cause = textOf(value["cause"], MAX_READING_CAUSE);
  if (cause === undefined) return `The cause of a reading, when several tests fail for it, is 1 to ${MAX_READING_CAUSE} characters.`;
  return { qualification, confidence, sources: sources as ReadingSource[], text, cause };
}

/** Whether a reading of a failed test is one the analyst gave, rather than why it gave none. */
export function isFailureReading(reading: ResultReading): reading is FailureReading {
  return !("unavailable" in reading);
}

/**
 * Reads what a client asks to qualify.
 *
 * @param value - The body: `{ path, title, qualification, comment? }`.
 * @returns What to qualify, its texts trimmed; or why it is refused, in a sentence that says what to give.
 */
export function qualificationDraftOf(value: unknown): QualificationDraft | string {
  if (!isRecord(value)) return 'A qualification is { "path", "title", "qualification", "comment"? }.';
  const path = textOf(value["path"], Number.MAX_SAFE_INTEGER);
  const title = textOf(value["title"], Number.MAX_SAFE_INTEGER);
  if (path === undefined || title === undefined) return "A qualification names the failed test by its path and its title.";
  const qualification = FAILURE_QUALIFICATIONS.find((known) => known === value["qualification"]);
  if (qualification === undefined) return `A failure is qualified as one of ${FAILURE_QUALIFICATIONS.join(", ")}.`;
  if (value["comment"] === undefined) return { path, title, qualification };
  const comment = textOf(value["comment"], MAX_QUALIFICATION_COMMENT);
  if (comment === undefined) return `The comment of a qualification is 1 to ${MAX_QUALIFICATION_COMMENT} characters.`;
  return { path, title, qualification, comment };
}
