import type { Browser, BrowserContext, ElementHandle, Locator, Page } from "playwright-core";
import {
  BrowsingRefusedError,
  type BrowsedPage,
  type Designation,
  type Given,
  type PressedKey,
  type ReplayAction,
  type Shown,
  type Shows,
} from "@open-qa-stack/domain";
import { PageRecording, type SharedPageListener } from "./page-recorder.ts";
import { focusedElement, heldValue, recordAgain, recordedNode, shownValue } from "./page-scripts.ts";
import { pageSnapshot } from "./page-snapshot.ts";
import { elementTarget } from "./recommended-target.ts";
import { locate, targetCode, type Target } from "./target.ts";
import { shortText } from "./short-text.ts";

/** The size of the page a person drives, in pixels: that of a laptop screen. */
export const SHARED_VIEWPORT = { width: 1280, height: 800 } as const;

export type { SharedPageListener } from "./page-recorder.ts";

/** What a gesture on an element did: where the page is afterwards, and the locator of the element, when one finds it alone. */
export interface ActedOn {
  readonly page: BrowsedPage;
  readonly locator?: string;
}

/** What an element shows, which a recording expects: where the page is, how a test finds the element, and what it shows. */
export interface Expected extends ActedOn {
  readonly shown: Shown;
}

/** What a text typed did: where the page is, the field that has the focus, and what it holds when it shows it. */
export interface Typed extends ActedOn {
  /** What the field holds; none for a password, or for an element that holds no value. */
  readonly value?: string;
}

/**
 * The page of one application a person drives from the console, in a browser context of its own: what it shows is
 * recorded by rrweb as it changes, and what the person does is done on it by Playwright.
 *
 * @remarks
 * The person designates an element by the node rrweb gave it in the document they see. Each document whole rrweb
 * records starts a generation, which numbers the nodes anew: a node of a generation past is refused, as the page
 * changed since. Gestures run one after the other, in the order they came. The page goes where the person takes
 * it: a person sees where they go, and no address is refused. The Playwright trace of the context is kept between
 * `startTrace` and `stopTrace`.
 */
export class SharedPage {
  readonly #context: BrowserContext;
  readonly #page: Page;
  readonly #uiUrl: string;
  #recording: PageRecording | undefined;
  #queue: Promise<unknown> = Promise.resolve();

  private constructor(context: BrowserContext, page: Page, uiUrl: string) {
    this.#context = context;
    this.#page = page;
    this.#uiUrl = uiUrl;
  }

  /**
   * Opens a page on the user interface of an application, recorded from its first document.
   *
   * @param browser - The browser that holds it.
   * @param uiUrl - The address of the user interface.
   * @param listener - Who is told what it shows.
   * @param timeoutMs - How long an action and a navigation wait, in milliseconds.
   * @returns The page, loaded.
   * @throws {@link BrowsingRefusedError} when the user interface cannot be loaded.
   */
  public static async open(browser: Browser, uiUrl: string, listener: SharedPageListener, timeoutMs: number): Promise<SharedPage> {
    const context = await browser.newContext({ viewport: SHARED_VIEWPORT, permissions: ["local-network-access"] });
    context.setDefaultTimeout(timeoutMs);
    const page = await context.newPage();
    const shared = new SharedPage(context, page, uiUrl);
    shared.#recording = await PageRecording.start(context, listener);
    try {
      await page.goto(uiUrl);
    } catch (failure) {
      await context.close();
      throw new BrowsingRefusedError(
        `The user interface at ${uiUrl} cannot be loaded: ${firstLine(failure)} Check that the application runs, then open it again.`,
      );
    }
    return shared;
  }

  /** @returns Where the page is now. */
  public async where(): Promise<BrowsedPage> {
    return { url: this.#page.url(), title: shortText(await this.#page.title()) };
  }

  /** Has the page record its document whole again, for a person who starts to follow it: a new generation starts. */
  public resync(): Promise<void> {
    return this.#serial(() => this.#page.evaluate(recordAgain));
  }

  /** Clicks an element. */
  public click(generation: number, node: number): Promise<ActedOn> {
    return this.#onElement(generation, node, (element) => element.click());
  }

  /** Chooses the option of a value in a list. */
  public select(generation: number, node: number, value: string): Promise<ActedOn> {
    return this.#onElement(generation, node, (element) => element.selectOption(value));
  }

  /** Fills a field with a value, which nothing of what it tells holds. */
  public fill(generation: number, node: number, value: string): Promise<ActedOn> {
    return this.#onElement(generation, node, (element) => element.fill(value));
  }

  /** Tells how a test finds an element, without acting on it. */
  public designate(generation: number, node: number): Promise<Designation> {
    return this.#onNode(generation, node, async (_element, target) => {
      if (target === undefined) return { page: await this.where() };
      // What designates the element is kept, without what only tells how a tool matches it.
      const { exact: _exact, ...element } = target;
      return { page: await this.where(), element, code: targetCode(target) };
    });
  }

  /** Reads what an element shows, which a recording expects, without acting on it: the value of a field but a password, else its text. */
  public expectation(generation: number, node: number): Promise<Expected> {
    return this.#onNode(generation, node, async (element, target) => {
      const value = await element.evaluate(shownValue);
      const text = value === null ? (await element.innerText()).replaceAll(/\s+/g, " ").trim() : "";
      const shown: Shown = value !== null ? { value } : text === "" ? undefined : { text };
      return { page: await this.where(), ...(target === undefined ? {} : { locator: targetCode(target) }), shown };
    });
  }

  /** A screenshot of what the page shows, a PNG image, the fields of passwords masked. */
  public capture(): Promise<Uint8Array> {
    return this.#serial(() => this.#page.screenshot({ type: "png", mask: [this.#page.locator('input[type="password"]')] }));
  }

  /** Tells what the page shows, as an agent reads it: its accessibility tree, with the locator of each element one acts on. */
  public snapshot(): Promise<string> {
    return this.#serial(async () => (await pageSnapshot(this.#page)).page);
  }

  /** Types a text where the page has its focus. */
  public type(text: string): Promise<Typed> {
    return this.#serial(async () => {
      await this.#page.keyboard.type(text);
      // A document always has an element with its focus: its body when no other has it.
      const focused = (await this.#page.evaluateHandle(focusedElement)).asElement()!;
      const field = await this.#field(focused);
      await focused.dispose();
      return { page: await this.where(), ...field };
    });
  }

  /** Presses a key where the page has its focus. */
  public press(key: PressedKey): Promise<ActedOn> {
    return this.#serial(async () => {
      await this.#page.keyboard.press(key);
      return { page: await this.where() };
    });
  }

  /** Scrolls the page by a number of pixels each way, from its middle. */
  public scroll(x: number, y: number): Promise<void> {
    return this.#serial(async () => {
      await this.#page.mouse.move(SHARED_VIEWPORT.width / 2, SHARED_VIEWPORT.height / 2);
      await this.#page.mouse.wheel(x, y);
    });
  }

  /**
   * Opens an address.
   *
   * @param url - The address, absolute or relative to the user interface.
   */
  public goto(url: string): Promise<ActedOn> {
    return this.#serial(async () => {
      await this.#open(url);
      return { page: await this.where() };
    });
  }

  /** Goes back, forward, or loads the page again. */
  public history(move: "back" | "forward" | "reload"): Promise<ActedOn> {
    return this.#serial(async () => {
      await this.#move(move);
      return { page: await this.where() };
    });
  }

  /**
   * Replays a step of a recording: by the locator of its element rather than by a node, as a test does.
   *
   * @param action - What to do.
   * @param valueOf - The value given, as recorded or read from its variable.
   * @returns Where the page is afterwards.
   * @throws {@link BrowsingRefusedError} saying why, when the step cannot be done on the page as it is.
   */
  public replay(action: ReplayAction, valueOf: (given: Given) => string): Promise<BrowsedPage> {
    return this.#serial(async () => {
      switch (action.kind) {
        case "goto":
          await this.#open(action.url);
          break;
        case "back":
        case "forward":
        case "reload":
          await this.#move(action.kind);
          break;
        default:
          try {
            await this.#replayed(action, valueOf);
          } catch (failure) {
            // A value its variable does not give says so itself.
            throw failure instanceof BrowsingRefusedError ? failure : new BrowsingRefusedError(`The step could not be replayed: ${firstLine(failure)}`);
          }
      }
      return this.where();
    });
  }

  /** Starts to keep the Playwright trace of the page: its actions, its documents and its screens. */
  public async startTrace(): Promise<void> {
    await this.#context.tracing.start({ screenshots: true, snapshots: true });
  }

  /** Stops keeping the trace, and writes it. */
  public stopTrace(path: string): Promise<void> {
    return this.#context.tracing.stop({ path });
  }

  /** Closes the page and its context. */
  public async close(): Promise<void> {
    await this.#context.close();
  }

  /** Does a gesture on an element of the generation the person saw, then tells where the page is and how a test finds the element. */
  #onElement(generation: number, node: number, act: (element: ElementHandle) => Promise<unknown>): Promise<ActedOn> {
    return this.#onNode(generation, node, async (element, target) => {
      await act(element);
      return { page: await this.where(), ...(target === undefined ? {} : { locator: targetCode(target) }) };
    });
  }

  /** Uses an element of the generation the person saw, with how a test finds it, read before anything is done to it. */
  #onNode<T>(generation: number, node: number, use: (element: ElementHandle, target: Target | undefined) => Promise<T>): Promise<T> {
    return this.#serial(async () => {
      if (generation !== this.#recording!.generation) throw new BrowsingRefusedError("The page changed since it was shown: act on it again as it is now.");
      const element = (await this.#page.evaluateHandle(recordedNode, node)).asElement();
      if (element === null) throw new BrowsingRefusedError("That element is no longer on the page: act on it again as it is now.");
      try {
        // The element is read before the gesture, which may take it off the page.
        return await use(element, await elementTarget(this.#page, element));
      } catch (failure) {
        throw new BrowsingRefusedError(`The gesture could not be done: ${firstLine(failure)}`);
      } finally {
        await element.dispose();
      }
    });
  }

  /** The locator of a field and what it holds, but for a password; nothing for an element that holds no value. */
  async #field(element: ElementHandle): Promise<Omit<Typed, "page">> {
    const held = await element.evaluate(heldValue);
    if (held === undefined) return {};
    const target = await elementTarget(this.#page, element);
    return { ...(target === undefined ? {} : { locator: targetCode(target) }), ...(held === null ? {} : { value: held }) };
  }

  /** Does a step on an element, or where the page has its focus. */
  async #replayed(action: Exclude<ReplayAction, { kind: "goto" | "back" | "forward" | "reload" }>, valueOf: (given: Given) => string): Promise<void> {
    const { keyboard } = this.#page;
    switch (action.kind) {
      case "click":
        return locate(this.#page, action.element).click();
      case "select":
        await locate(this.#page, action.element).selectOption(action.value);
        return;
      case "fill":
        return locate(this.#page, action.element).fill(valueOf(action.value));
      case "type":
        return keyboard.type(valueOf(action.text));
      case "press":
        return keyboard.press(action.key);
      case "expect":
        return this.#expected(locate(this.#page, action.element), action.shows, action.not === true);
    }
  }

  /**
   * Checks that an element is visible, and shows what a step expects of it — or does not, when it is expected not to:
   * an element expected not visible is waited hidden; how many elements a locator finds is waited for.
   */
  async #expected(element: Locator, shows: Shows | undefined, not: boolean): Promise<void> {
    if (shows !== undefined && "count" in shows) return this.#counted(element, shows.count, not);
    await element.waitFor({ state: not && shows === undefined ? "hidden" : "visible" });
    if (shows === undefined) return;
    const value = await element.evaluate(shownValue);
    const shown = value ?? (await element.innerText()).replaceAll(/\s+/g, " ").trim();
    const expected = "value" in shows ? shows.value : "text" in shows ? shows.text : shows.contains;
    if (("contains" in shows ? shown.includes(expected) : shown === expected) !== not) return;
    throw new BrowsingRefusedError(
      `The element shows ${JSON.stringify(shown)}, where the recording expects ${not ? "anything but " : ""}${JSON.stringify(expected)}.`,
    );
  }

  /** Waits for a locator to find so many elements, or checks that it does not. */
  async #counted(elements: Locator, count: number, not: boolean): Promise<void> {
    if (!not) {
      const found = async () => {
        if (count > 0) await elements.nth(count - 1).waitFor({ state: "attached" });
        await elements.nth(count).waitFor({ state: "detached" });
      };
      return found().catch(async () => {
        throw new BrowsingRefusedError(`The page shows ${await elements.count()} of the element, where the recording expects ${count}.`);
      });
    }
    if ((await elements.count()) === count)
      throw new BrowsingRefusedError(`The page shows ${count} of the element, where the recording expects any other number.`);
  }

  /** Opens an address, absolute or relative to the user interface. */
  async #open(url: string): Promise<void> {
    const address = URL.parse(url, this.#uiUrl);
    if (address === null || !["http:", "https:"].includes(address.protocol))
      throw new BrowsingRefusedError(`${url} is no address of a page: give one that starts with http:// or https://, or a path of the application.`);
    await this.#moved(() => this.#page.goto(address.href));
  }

  /** Goes back, forward, or loads the page again. */
  #move(move: "back" | "forward" | "reload"): Promise<void> {
    return this.#moved(() => (move === "back" ? this.#page.goBack() : move === "forward" ? this.#page.goForward() : this.#page.reload()));
  }

  /** Moves the page, and says why when it does not load. */
  async #moved(move: () => Promise<unknown>): Promise<void> {
    try {
      await move();
    } catch (failure) {
      throw new BrowsingRefusedError(`The page did not load: ${firstLine(failure)}`);
    }
  }

  /** Runs a gesture once those before it are done, whether they succeeded or not. */
  #serial<T>(run: () => Promise<T>): Promise<T> {
    const done = this.#queue.then(run, run);
    this.#queue = done.catch(() => undefined);
    return done;
  }
}

/** The first line of what Playwright raised, which is an error. */
function firstLine(failure: unknown): string {
  return (failure as Error).message.split("\n")[0]!;
}
