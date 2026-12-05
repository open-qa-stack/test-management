import type { AgentScreenEvent } from "@open-qa-stack/domain/sessions";

/** The type rrweb gives the event that starts a document whole: it tells its address and its size. */
const META = 4;

/** What rrweb recorded of a page, as far as the screen reads it. */
interface Recorded {
  readonly type?: unknown;
  readonly data?: { readonly width?: unknown };
}

/** What to do with an event of the pages of the agents: play it, or play the page of another application from its document whole. */
export type PagesStep =
  | { readonly kind: "add"; readonly event: unknown }
  | { readonly kind: "replay"; readonly application: string; readonly width: number | undefined; readonly events: readonly unknown[] };

/**
 * The pages the agents of a session drive, as a person is shown one at a time: that of the application that told the
 * latest event.
 *
 * @remarks
 * The events of each application are kept from its latest document whole, so that its page is played again from
 * there when it is shown anew. An event that comes before the first document whole of its application is not shown.
 */
export class AgentPages {
  readonly #pages = new Map<string, unknown[]>();
  #shown: string | undefined;

  /**
   * @param told - A page event of the stream.
   * @returns What the screen does with it; nothing for an event it cannot show yet.
   */
  take(told: Extract<AgentScreenEvent, { kind: "page" }>): PagesStep | undefined {
    const { application, event } = told;
    const recorded = event as Recorded;
    if (recorded.type === META) this.#pages.set(application, [event]);
    else this.#pages.get(application)?.push(event);
    const events = this.#pages.get(application);
    if (events === undefined) return undefined;
    if (this.#shown === application && recorded.type !== META) return { kind: "add", event };
    this.#shown = application;
    const width = (events[0] as Recorded).data?.width;
    return { kind: "replay", application, width: typeof width === "number" ? width : undefined, events: [...events] };
  }
}
