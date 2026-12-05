import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { Observable, ReplaySubject, takeUntil } from "rxjs";
import type { BrowsingEvent } from "@open-qa-stack/domain/sessions";
import { SharedBrowsers } from "@open-qa-stack/engine";

/**
 * What the browsers of the instance show, as the HTTP server streams it, and the browsers themselves, which close with
 * the server: the recordings that run are kept first.
 */
@Injectable()
export class BrowserStreams implements OnModuleDestroy {
  readonly #browsers: SharedBrowsers;
  readonly #logger = new Logger("Browsers");
  /** Replayed, so that a stream subscribed to once the API closes ends at once instead of holding the server open. */
  readonly #closing = new ReplaySubject<void>(1);

  constructor(browsers: SharedBrowsers) {
    this.#browsers = browsers;
  }

  /**
   * Follows a browser.
   *
   * @remarks
   * The browser records its page whole again for the follower as soon as it follows, before the stream is subscribed to:
   * what it tells meanwhile waits for the subscription, and is not lost.
   *
   * @param id - The identifier of the browser.
   * @returns Its events, from its page whole, which end once it closes or the API does, and are left when the client leaves.
   * @throws `UnknownBrowserError` when no browser is open under the identifier.
   */
  async of(id: string): Promise<Observable<BrowsingEvent>> {
    const waiting: BrowsingEvent[] = [];
    let told: ((event: BrowsingEvent) => void) | undefined;
    const leave = await this.#browsers.follow(id, (event) => (told === undefined ? waiting.push(event) : told(event)));
    const followed = new Observable<BrowsingEvent>((subscriber) => {
      told = (event) => {
        subscriber.next(event);
        if (event.kind === "closed") subscriber.complete();
      };
      for (const event of waiting.splice(0)) told(event);
      return leave;
    });
    return followed.pipe(takeUntil(this.#closing));
  }

  /** Ends every stream, and closes every browser, keeping the recordings that run, so that the server can close. */
  async onModuleDestroy(): Promise<void> {
    this.#closing.next();
    try {
      await this.#browsers.closeAll();
    } catch (error) {
      this.#logger.warn(`The browsers of the instance did not all close: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
