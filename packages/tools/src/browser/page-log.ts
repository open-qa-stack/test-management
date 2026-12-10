import type { Page, Request } from "playwright-core";
import { shortText } from "./short-text.ts";

/** A request of the page, as the network tool shows it. */
export interface NetworkEntry {
  /** HTTP method. */
  readonly method: string;
  /** Address requested, cut when very long. */
  readonly url: string;
  /** What the browser fetched it as: `document`, `fetch`, `xhr`, `script`… */
  readonly resourceType: string;
  /** Status of the response, once one came. */
  readonly status?: number;
  /** Why no response came: a network failure, or a navigation the harness refused. */
  readonly failure?: string;
  /** Present while neither a response nor a failure came. */
  readonly pending?: true;
  /** For a call that writes, when its answers are asked: the body it sent, as JSON parsed or as a text. */
  readonly sent?: unknown;
  /** For a call that writes and succeeded, when its answers are asked: the body it answered, as JSON parsed. */
  readonly answer?: unknown;
}

/** A message of the page's console, or an uncaught error of the page. */
export interface ConsoleEntry {
  /** `log`, `warning`, `error`…, or `pageerror` for an uncaught error. */
  readonly type: string;
  /** The message, cut when very long. */
  readonly text: string;
}

/** Resource types an agent reads by default: what the page asks of the servers, not its assets. */
const CALLS = new Set(["document", "fetch", "xhr"]);

/** The methods of a request that creates, changes or removes data. */
const WRITING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Most characters of an answer kept: a longer one is no record just created. */
const MAX_ANSWER = 20_000;

/** Failure of a navigation the harness refused. */
export const REFUSED = "refused: the address is not one of the application's";

type Outcome = { readonly status: number } | { readonly failure: string };

/** A request as it is kept: its outcome comes later, if ever, and so does the answer of a call that writes. */
interface Exchange {
  readonly request: Request;
  outcome?: Outcome;
  /** The body a call that writes and succeeded answered, while it is read, then once read: JSON parsed, or none. */
  answer?: Promise<unknown>;
}

/**
 * Keeps the last requests and console messages of a page, for the agent to read after an action.
 *
 * @remarks
 * A request is kept as soon as it leaves, so that one still in flight shows as pending. Only the
 * `capacity` most recent entries of each kind are kept, so that a long exploration does not grow without
 * bound.
 */
export class PageLog {
  private readonly capacity: number;
  private readonly exchanges: Exchange[] = [];
  private readonly messages: ConsoleEntry[] = [];

  /** @param capacity - Entries kept of each kind. */
  public constructor(capacity: number) {
    this.capacity = capacity;
  }

  /**
   * Starts recording what the page requests and logs.
   *
   * @param page - The page to listen to.
   */
  public listen(page: Page): void {
    page.on("request", (request) => {
      this.keep(this.exchanges, { request });
    });
    page.on("response", (response) => {
      const request = response.request();
      this.settle(request, { status: response.status() });
      // What a call of the page that writes answered tells the records it created, as an answer of the API does.
      const exchange = this.exchanges.find((e) => e.request === request);
      if (exchange !== undefined && writes(request) && response.status() < 400)
        exchange.answer = response
          .text()
          .then((text) => (text.length > MAX_ANSWER ? undefined : (JSON.parse(text) as unknown)))
          .catch(() => undefined);
    });
    page.on("requestfailed", (request) => {
      // Playwright gives the reason of every request that failed.
      this.settle(request, { failure: (request.failure() as { errorText: string }).errorText });
    });
    page.on("console", (message) => {
      this.keep(this.messages, { type: message.type(), text: shortText(message.text()) });
    });
    page.on("pageerror", (error) => {
      this.keep(this.messages, { type: "pageerror", text: shortText(error.message) });
    });
  }

  /**
   * Records that the harness refused a navigation, in place of the failure the page sees for it.
   *
   * @param request - The refused request.
   */
  public refuse(request: Request): void {
    this.settle(request, { failure: REFUSED });
  }

  /**
   * Lists the latest requests of the page.
   *
   * @param limit - Most entries to return.
   * @param assets - Whether to include scripts, styles, images and fonts that did not fail.
   * @returns The most recent requests, oldest first.
   */
  public network(limit: number, assets: boolean): NetworkEntry[] {
    return this.listed(limit, assets).map(entryOf);
  }

  /**
   * Lists the latest requests of the page, each call that writes with the body it sent and, once it is read, the body
   * it answered; a call that sends a password, such as a sign-in, without either.
   *
   * @param limit - Most entries to return.
   * @param assets - Whether to include scripts, styles, images and fonts that did not fail.
   * @returns The most recent requests, oldest first.
   */
  public async answered(limit: number, assets: boolean): Promise<NetworkEntry[]> {
    return Promise.all(
      this.listed(limit, assets).map(async (exchange) => {
        const sent = sentOf(exchange.request);
        if (!writes(exchange.request) || holdsPassword(sent)) return entryOf(exchange);
        const answer = await exchange.answer;
        return { ...entryOf(exchange), ...(sent === undefined ? {} : { sent }), ...(answer === undefined ? {} : { answer }) };
      }),
    );
  }

  /**
   * Lists the latest console messages and page errors.
   *
   * @param limit - Most entries to return.
   * @returns The most recent ones, oldest first.
   */
  public console(limit: number): ConsoleEntry[] {
    return this.messages.slice(-limit);
  }

  /** The latest requests kept, those an agent reads by default or all of them. */
  private listed(limit: number, assets: boolean): Exchange[] {
    return this.exchanges
      .filter(({ request, outcome }) => assets || CALLS.has(request.resourceType()) || (outcome !== undefined && "failure" in outcome))
      .slice(-limit);
  }

  /** Gives a kept request its outcome, once: a refusal is not overwritten by the failure it causes. */
  private settle(request: Request, outcome: Outcome): void {
    const exchange = this.exchanges.find((e) => e.request === request);
    if (exchange !== undefined && exchange.outcome === undefined) exchange.outcome = outcome;
  }

  private keep<T>(entries: T[], entry: T): void {
    entries.push(entry);
    if (entries.length > this.capacity) entries.shift();
  }
}

/** A request kept, as the network tool shows it. */
function entryOf({ request, outcome }: Exchange): NetworkEntry {
  return { method: request.method(), url: shortText(request.url()), resourceType: request.resourceType(), ...(outcome ?? { pending: true }) };
}

/** Whether a request is a call of the page that writes: of the kinds an agent reads by default, with a method that writes. */
function writes(request: Request): boolean {
  return CALLS.has(request.resourceType()) && WRITING.has(request.method().toUpperCase());
}

/** The body a request sent: JSON parsed when it is JSON, its text otherwise; none without one. */
function sentOf(request: Request): unknown {
  const text = request.postData();
  if (text === null) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** A key of a body that holds a password. */
const PASSWORD = /pass(?:word)?$/i;

/** Whether a body sent holds a password, under a key of its own or in a form encoded as a text. */
function holdsPassword(sent: unknown): boolean {
  if (typeof sent === "string") return /(?:^|&)[^=&]*pass(?:word)?=/i.test(sent);
  if (typeof sent !== "object" || sent === null) return false;
  return Object.entries(sent).some(([key, value]) => PASSWORD.test(key) || holdsPassword(value));
}
