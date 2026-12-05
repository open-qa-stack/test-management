import type { Designation } from "@open-qa-stack/domain";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { BrowserContext, Page } from "playwright-core";

/** The name of the function the page calls to hand over what rrweb records. */
const EMIT = "__oqasEmit";

/** The type rrweb gives the event that starts a document whole, which numbers its nodes anew: it tells its address and size. */
const META = 4;

/** The recorder of rrweb, as a script a page runs: built once, from the package that ships it. */
let recorder: string | undefined;

/**
 * The script each document of the page runs before its own: rrweb, shielded from a loader of modules the page may
 * declare, which records the top document and hands each event over as JSON. A password typed is masked in what it
 * records, so that the console never shows one.
 */
function recorderScript(): string {
  if (recorder === undefined) {
    const require = createRequire(import.meta.url);
    const bundle = readFileSync(join(dirname(require.resolve("@rrweb/record")), "record.umd.min.cjs"), "utf8");
    recorder = `(function (define, exports, module) {${bundle}\n}).call(window);
if (window.top === window)
  window.rrwebRecord.record({
    emit: (event) => window.${EMIT}(JSON.stringify(event)),
    maskInputOptions: { password: true },
    sampling: { scroll: 150, input: "last" },
  });`;
  }
  return recorder;
}

/**
 * Receives each event rrweb records of the page, in order, and the generation of the document it belongs to, from 1. A
 * document whole tells the address of the page it holds.
 */
export type SharedPageListener = (event: unknown, generation: number) => void;

/**
 * Who watches the pages an agent drives: told each event rrweb records of them, as a person who follows the agent
 * sees them.
 */
export interface PageWatcher {
  /**
   * A page of an application opened.
   *
   * @param application - The identifier of the application.
   * @param recordAgain - Has the page record its document whole again, for one who starts to follow it.
   * @param designate - Tells how a test finds an element of the page, by its node in the generation a person saw.
   */
  opened(application: string, recordAgain: () => Promise<void>, designate: (generation: number, node: number) => Promise<Designation>): void;
  /** An event rrweb recorded of the page of an application, and the generation of its document, from 1. */
  told(application: string, event: unknown, generation: number): void;
}

/**
 * What rrweb records of the pages of a browser context, from their first document: each document whole starts a
 * generation, which numbers its nodes anew.
 */
export class PageRecording {
  #generation = 0;

  private constructor() {}

  /** The generation of the document shown, from 1; 0 before the first. */
  public get generation(): number {
    return this.#generation;
  }

  /**
   * Has the page of a context record what it shows, before its first document: another page of the context, such as
   * the tab of another application a replay opens, is not told.
   *
   * @param context - The context.
   * @param page - The page told.
   * @param listener - Who is told each event.
   * @returns The recording.
   */
  public static async start(context: BrowserContext, page: Page, listener: SharedPageListener): Promise<PageRecording> {
    const recording = new PageRecording();
    await context.exposeBinding(EMIT, (source, json: string) => {
      if (source.page !== page) return;
      const event = JSON.parse(json) as { readonly type?: unknown };
      if (event.type === META) recording.#generation++;
      // An event of the loading of the first document, before rrweb records it whole, belongs to none a person can be shown.
      if (recording.#generation > 0) listener(event, recording.#generation);
    });
    await context.addInitScript(recorderScript());
    return recording;
  }
}
