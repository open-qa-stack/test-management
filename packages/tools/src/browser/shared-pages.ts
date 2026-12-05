import { chromium, type Browser } from "playwright-core";
import { SharedPage, type SharedPageListener } from "./shared-page.ts";

/**
 * The browser of an instance that holds the pages people drive from the console, each in a context of its own.
 *
 * @remarks
 * It starts with the first page. A start that fails is not kept, so that the next page tries again.
 */
export class SharedPages {
  readonly #launch: () => Promise<Browser>;
  #browser: Promise<Browser> | undefined;

  /** @param launch - Starts the browser; Chromium by default. */
  constructor(launch: () => Promise<Browser> = () => chromium.launch()) {
    this.#launch = launch;
  }

  /**
   * Opens a page on a user interface, recorded from its first document.
   *
   * @param uiUrl - The address of the user interface.
   * @param listener - Receives what rrweb records of it.
   * @param timeoutMs - How long a gesture and a navigation wait, in milliseconds.
   * @returns The page, loaded.
   * @throws `BrowsingRefusedError` when the user interface cannot be loaded; what the launch raised when the browser does not start.
   */
  async open(uiUrl: string, listener: SharedPageListener, timeoutMs: number): Promise<SharedPage> {
    this.#browser ??= this.#launch().catch((failure: unknown) => {
      this.#browser = undefined;
      throw failure;
    });
    return SharedPage.open(await this.#browser, uiUrl, listener, timeoutMs);
  }

  /** Closes the browser and every page it holds; the next page starts it again. */
  async close(): Promise<void> {
    const browser = this.#browser;
    this.#browser = undefined;
    await (await browser)?.close();
  }
}
