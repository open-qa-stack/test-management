import { createRequire } from "node:module";
import type { TextPattern, TracedAction, TracedLocator } from "@open-qa-stack/domain";

/** What the bundle of Playwright gives that a trace is read with: its archives, and its locators as a list of parts. */
interface CoreBundle {
  readonly utils: {
    readonly ZipFile: new (file: string) => { entries(): Promise<string[]>; read(entry: string): Promise<Buffer>; close(): void };
  };
  readonly iso: { asLocator(language: "jsonl", selector: string): string };
}

// The bundle is the one Playwright reads its traces with in its own trace viewer; it writes no types.
const { utils, iso } = createRequire(import.meta.url)("playwright-core/lib/coreBundle") as CoreBundle;

/** A file of the archive that holds what a context of the browser did: numbered in the trace of a test, alone in that of a library. */
const CONTEXT_TRACE = /^(?:\d+-)?trace\.trace$/;

/** A line of a trace, of the kinds read here. */
type TraceLine =
  | { readonly type: "context-options"; readonly wallTime: number; readonly monotonicTime: number }
  | { readonly type: "before"; readonly callId: string; readonly startTime: number; readonly method: string; readonly params?: Record<string, unknown> }
  | {
      readonly type: "frame-snapshot";
      readonly snapshot: {
        readonly callId: string;
        readonly phase: string;
        readonly pageId: string;
        readonly frameUrl: string;
        readonly isMainFrame?: boolean;
      };
    }
  | { readonly type: "other" };

/** The page an action was done on, and where it was then, as the snapshots of the main frame tell it. */
interface Where {
  readonly page: string;
  readonly url: string;
}

/**
 * The locator of a selector of the trace, as a list of parts; none for a selector it cannot read.
 *
 * @remarks
 * Playwright writes the parts as JSON, where a regular expression is an empty object: while it writes them, a pattern
 * writes its source and its flags instead, so that a text or a name found by one is kept.
 */
function locatorOf(selector: unknown): TracedLocator | undefined {
  if (typeof selector !== "string") return undefined;
  Object.defineProperty(RegExp.prototype, "toJSON", { configurable: true, value: patternJson });
  try {
    return JSON.parse(iso.asLocator("jsonl", selector)) as TracedLocator;
  } catch {
    return undefined;
  } finally {
    Reflect.deleteProperty(RegExp.prototype, "toJSON");
  }
}

/** A regular expression as JSON, its source and its flags. */
function patternJson(this: RegExp): TextPattern {
  return { pattern: this.source, flags: this.flags };
}

/** What one context of the browser did, from the lines of its file, each action at its time on the monotonic clock. */
function contextActions(lines: readonly TraceLine[]): (TracedAction & { readonly time: number })[] {
  let clock: { wall: number; monotonic: number } | undefined;
  const where = new Map<string, Where>();
  const before: Extract<TraceLine, { type: "before" }>[] = [];
  for (const line of lines)
    if (line.type === "context-options") clock = { wall: line.wallTime, monotonic: line.monotonicTime };
    else if (line.type === "before") before.push(line);
    else if (line.type === "frame-snapshot" && line.snapshot.isMainFrame !== false) {
      const { callId, phase, pageId, frameUrl } = line.snapshot;
      // Where the page is once the action is done wins over where it was before.
      if (phase === "after" || !where.has(callId)) where.set(callId, { page: pageId, url: frameUrl });
    }
  return before.flatMap(({ callId, startTime, method, params = {} }) => {
    const done = where.get(callId);
    if (done === undefined) return [];
    const locator = locatorOf(params["selector"]);
    const wall = clock === undefined ? startTime : clock.wall + (startTime - clock.monotonic);
    return [{ method, params, at: new Date(wall).toISOString(), ...done, ...(locator === undefined ? {} : { locator }), time: startTime }];
  });
}

/** A line of a trace as JSON, or nothing for one that is not. */
function lineOf(text: string): TraceLine {
  try {
    return JSON.parse(text) as TraceLine;
  } catch {
    return { type: "other" };
  }
}

/**
 * What a run of a test did on its pages, as the Playwright trace it kept tells it: each action on a page or an
 * element, in order, with the page it was done on, where that page was once it was done, and its locator.
 *
 * @remarks
 * The archive is read as the trace viewer of Playwright reads it, with the bundle of Playwright itself: each context of
 * the browser writes the actions done in it to a file of its own, beside the snapshots of its frames. An action of
 * which no snapshot of a main frame tells the page — the opening of a page, say — is left out.
 *
 * @param file - The absolute path of the archive of the trace.
 * @returns The actions, in the order they were done.
 * @throws When the file cannot be read, or is no archive.
 */
export async function traceActions(file: string): Promise<TracedAction[]> {
  const zip = new utils.ZipFile(file);
  try {
    const entries = (await zip.entries()).filter((entry) => CONTEXT_TRACE.test(entry));
    const contexts = await Promise.all(
      entries.map(async (entry) => contextActions((await zip.read(entry)).toString("utf8").split("\n").filter(Boolean).map(lineOf))),
    );
    return contexts
      .flat()
      .sort((one, other) => one.time - other.time)
      .map(({ time: _time, ...action }) => action);
  } finally {
    zip.close();
  }
}
