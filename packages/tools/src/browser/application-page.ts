import { setTimeout as wait } from "node:timers/promises";
import { errors, type Browser, type Frame, type Locator, type Page, type Route } from "playwright-core";
import { PageLog, type ConsoleEntry, type NetworkEntry } from "./page-log.ts";
import { designatedNode } from "./designated-node.ts";
import { PageRecording, type PageWatcher } from "./page-recorder.ts";
import { recordAgain } from "./page-scripts.ts";
import { pageSnapshot, type PageSnapshot } from "./page-snapshot.ts";
import { distinguishable } from "./recommended-target.ts";
import { holdsOne } from "./element-facts.ts";
import { iconNamed } from "./icon-free-target.ts";
import { renderedText } from "./rendered-text.ts";
import { shortText } from "./short-text.ts";
import { locate, targetCode, type NameMatch, type Target } from "./target.ts";

/** Entries of each kind a page log keeps. */
export const LOG_CAPACITY = 50;
/** Most redirects a navigation may follow. */
export const MAX_REDIRECTS = 10;
/** How long a page must send no request to be held as settled, in milliseconds. */
export const QUIET_MS = 300;
/** How often the requests of a page are looked at while it settles, in milliseconds. */
const POLL_MS = 50;
/** Roles of the fields a label names. */
const FIELD_ROLES = ["textbox", "searchbox", "combobox", "spinbutton", "listbox", "slider", "checkbox", "radio", "switch"] as const;
/** The fields whose value a capture covers. */
const PASSWORD_FIELDS = 'input[type="password"]';
/** The fields whose value shows as text. */
const SHOWN_FIELDS = 'input:not([type="password"]):not([type="hidden"]), textarea';

/** Where an application's page may go. */
export interface PageScope {
  /** Identifier of the application, for messages. */
  readonly applicationId: string;
  /** Address of its user interface, where the page opens and against which relative addresses resolve. */
  readonly uiUrl: string;
  /** Origins the page may navigate to: its user interface and its APIs. */
  readonly origins: ReadonlySet<string>;
}

/** How long the page waits, in milliseconds. */
export interface PageTimeouts {
  /** For an element to be ready for an action. */
  readonly actionMs: number;
  /** For an element to act on to be on the page at all: an action on a target that matches nothing fails once it is over. */
  readonly missingMs: number;
  /** For a navigation to load. */
  readonly navigationMs: number;
  /** For the requests of the page to end, after it is opened or acted on. */
  readonly settleMs: number;
}

/** Where the page is. */
export interface PageState {
  /** Address of the page, cut when very long. */
  readonly url: string;
  /** Title of the page, cut when very long. */
  readonly title: string;
}

/** What a target designates on the page as it is now. */
export interface TargetMatch {
  /** The locator of the target, as a test writes it. */
  readonly code: string;
  /** How many elements it designates. */
  readonly count: number;
  /** Whether it designates one element, which the page shows. */
  readonly visible: boolean;
}

/** What to wait for: an element in a state, or an address that contains a text. */
export type Until = { readonly target: Target; readonly state: "visible" | "hidden" } | { readonly urlIncludes: string };

/**
 * The page of one application in a browser context of its own, kept on the application's addresses.
 *
 * @remarks
 * Once it is opened or acted on, the page is given time to load what it asks its services, so that it is
 * read with its data. A navigation of the page, whatever starts it, is refused unless it goes to one of the origins of the
 * application. Its redirects are followed hop by hop by the harness before the browser receives an answer,
 * so that no redirect reaches another origin either; the browser is then sent to the last address, which is
 * thus requested twice. A form sent with `POST` is sent once, the hops after a `303` going by `GET`. A refused navigation is cancelled the way a
 * browser cancels one, the page stays where it was, and the refusal shows in the network log. Requests that
 * are not navigations are not filtered. An action that fails says why, followed by a fresh snapshot of the
 * page, so that the agent can choose its next step without another call: that its target matches no element,
 * with the target of the one field a label that matches nothing names; or that its element is disabled.
 */
export class ApplicationPage {
  private readonly scope: PageScope;
  private readonly timeouts: PageTimeouts;
  private readonly page: Page;
  private readonly log: PageLog;
  /** The requests the page sent that have not ended. */
  private pending = 0;

  private constructor(scope: PageScope, timeouts: PageTimeouts, page: Page, log: PageLog) {
    this.scope = scope;
    this.timeouts = timeouts;
    this.page = page;
    this.log = log;
  }

  /**
   * Opens a new browser context on the application's user interface.
   *
   * @param browser - The browser of the session.
   * @param scope - The application's addresses.
   * @param timeouts - How long the page waits.
   * @param watcher - Who watches the page as the agent drives it, told what rrweb records of it; none by default.
   * @returns The page, loaded.
   * @throws Error when the user interface cannot be loaded.
   */
  public static async open(browser: Browser, scope: PageScope, timeouts: PageTimeouts, watcher?: PageWatcher): Promise<ApplicationPage> {
    // The page is served through the guard, which hides where it comes from: without this grant, the browser refuses the calls a local interface makes to its own local services.
    const context = await browser.newContext({ permissions: ["local-network-access"] });
    context.setDefaultTimeout(timeouts.actionMs);
    context.setDefaultNavigationTimeout(timeouts.navigationMs);
    const page = await context.newPage();
    const log = new PageLog(LOG_CAPACITY);
    log.listen(page);
    const opened = new ApplicationPage(scope, timeouts, page, log);
    page.on("request", () => opened.pending++);
    page.on("requestfinished", () => opened.pending--);
    page.on("requestfailed", () => opened.pending--);
    await context.route("**/*", (route) => opened.guard(route));
    if (watcher !== undefined) {
      const recording = await PageRecording.start(context, page, (event, generation) => watcher.told(scope.applicationId, event, generation));
      watcher.opened(
        scope.applicationId,
        () => page.evaluate(recordAgain),
        (generation, node) => designatedNode(page, recording.generation, generation, node),
      );
    }
    try {
      await page.goto(scope.uiUrl);
      await opened.settled();
    } catch (failure) {
      await context.close();
      throw new Error(`The user interface of ${scope.applicationId} at ${scope.uiUrl} cannot be loaded: ${firstLine(failure)}`);
    }
    return opened;
  }

  /**
   * Where the page is now.
   *
   * @returns Its address and title.
   */
  public async state(): Promise<PageState> {
    return { url: shortText(this.page.url()), title: shortText(await this.page.title()) };
  }

  /**
   * Opens an address of the application.
   *
   * @param url - The address, absolute or relative to the user interface.
   * @throws Error when the address is not one of the application's, or does not load.
   */
  public async goto(url: string): Promise<void> {
    const address = URL.parse(url, this.scope.uiUrl);
    if (address === null || !this.allows(address)) {
      throw new Error(`${shortText(url)} is not an address of ${this.scope.applicationId}; allowed origins: ${[...this.scope.origins].join(", ")}.`);
    }
    try {
      await this.page.goto(address.href);
    } catch (failure) {
      throw new Error(`${shortText(address.href)} did not load: ${firstLine(failure)}`);
    }
    await this.settled();
  }

  /**
   * Reads what the page shows, or one part of it.
   *
   * @param within - The one element whose subtree to read, such as a table or a dialog; the whole page
   * otherwise. Found by role, it is named by a part of its name, as the part of the page that holds an
   * element is: the name of a row is the text of all its cells.
   * @returns Its snapshot.
   * @throws Error when the page cannot be read, for instance while it navigates; or, with `within`, when no
   * element, or more than one, matches it in time.
   */
  public async snapshot(within?: Target): Promise<PageSnapshot> {
    if (within === undefined) return pageSnapshot(this.page);
    const part = locate(this.page, within, "part");
    try {
      // A snapshot does not wait for its element: the wait tells a missing element from several.
      await part.waitFor({ state: "attached" });
      return await pageSnapshot(this.page, part);
    } catch (failure) {
      throw await this.failed(failure, `${targetCode(within, "part")} did not appear within ${this.timeouts.actionMs} ms.`, within, "part");
    }
  }

  /**
   * Counts the elements a target designates on the page as it is now, without waiting for any.
   *
   * @param target - The element.
   * @returns Its locator, how many elements it designates, and whether it is one element the page shows.
   */
  public async matches(target: Target): Promise<TargetMatch> {
    const found = locate(this.page, target);
    const count = await found.count();
    return { code: targetCode(target), count, visible: count === 1 && (await found.isVisible()) };
  }

  /** @returns The path of the page, from the root of its site, without its query. */
  public path(): string {
    return new URL(this.page.url()).pathname;
  }

  /**
   * Tells which of some zones holds an element the page shows now, or is that element.
   *
   * @param target - The element.
   * @param zones - The zones, each designated as an element is.
   * @returns The index of the first zone that holds one of the elements the target designates; none when no zone
   * does, or when the page shows no such element yet.
   */
  public async zoneOf(target: Target, zones: readonly Target[]): Promise<number | undefined> {
    const elements = await locate(this.page, target).elementHandles();
    try {
      for (const [index, zone] of zones.entries()) {
        const holds = await locate(this.page, zone).evaluateAll(holdsOne, elements);
        if (holds) return index;
      }
      return undefined;
    } finally {
      await Promise.all(elements.map((element) => element.dispose()));
    }
  }

  /**
   * Acts on one element, once Playwright finds it ready.
   *
   * @remarks
   * The page is settled when it is acted on: a target that matches no element is given the short time an
   * element being drawn needs, not the whole time an element that is there is given to become ready.
   *
   * @param target - The element.
   * @param action - What to do with its locator.
   * @throws Error saying why the action failed, with a snapshot of the page.
   */
  public async act(target: Target, action: (locator: Locator) => Promise<unknown>): Promise<void> {
    const found = locate(this.page, target);
    try {
      await found.first().waitFor({ state: "attached", timeout: this.timeouts.missingMs });
    } catch (failure) {
      throw await this.failed(failure, `${targetCode(target)} did not appear within ${this.timeouts.missingMs} ms.`, target);
    }
    try {
      await action(found);
    } catch (failure) {
      throw await this.failed(failure, `${targetCode(target)} did not become ready within ${this.timeouts.actionMs} ms.`, target);
    }
    await this.settled();
  }

  /**
   * Waits until the page has sent no request for `QUIET_MS`, so that what it loads from its services is
   * on the screen when it is read; gives up once the settling time is over, as for a page that keeps a
   * request open.
   */
  private async settled(): Promise<void> {
    const deadline = Date.now() + this.timeouts.settleMs;
    let quietSince = Date.now();
    while (Date.now() < deadline) {
      if (this.pending > 0) quietSince = Date.now();
      else if (Date.now() - quietSince >= QUIET_MS) return;
      await wait(POLL_MS);
    }
  }

  /**
   * Waits for an element to reach a state, or for the address to contain a text.
   *
   * @param until - What to wait for.
   * @param timeoutMs - How long to wait.
   * @throws Error when it did not happen in time, with a snapshot of the page.
   */
  public async waitFor(until: Until, timeoutMs: number): Promise<void> {
    try {
      if ("urlIncludes" in until) {
        await this.page.waitForURL((url) => url.href.includes(until.urlIncludes), { timeout: timeoutMs });
      } else {
        await locate(this.page, until.target).waitFor({ state: until.state, timeout: timeoutMs });
      }
    } catch (failure) {
      if ("urlIncludes" in until) {
        throw await this.failed(failure, `The address did not come to include ${JSON.stringify(until.urlIncludes)} within ${timeoutMs} ms.`);
      }
      throw await this.failed(failure, `${targetCode(until.target)} did not become ${until.state} within ${timeoutMs} ms.`, until.target);
    }
  }

  /**
   * Writes an image of the page.
   *
   * @param path - File to write the PNG image to.
   * @param fullPage - Whether to capture the whole page rather than the viewport.
   * @throws Error when the page cannot be captured or the file written.
   */
  public async screenshot(path: string, fullPage: boolean): Promise<void> {
    await this.page.screenshot({ path, fullPage });
  }

  /**
   * Writes an image of the page, or of one element, each password field covered, and gives it.
   *
   * @remarks
   * The image is taken at the scale of the page, never reduced: the viewport, the whole page, or the box of
   * the element, which shows a part of the page at the same scale. A password field, of the page or of one
   * of its frames, is covered by a box of one colour, whatever it holds or shows.
   *
   * @param path - File to write the PNG image to.
   * @param area - The element to capture, or whether to capture the whole page rather than the viewport.
   * @returns The PNG image.
   * @throws Error when the page cannot be captured or the file written; or, for an element, when no element,
   * or more than one, matches it in time, with a snapshot of the page.
   */
  public async capture(path: string, area: { readonly within: Target } | { readonly fullPage: boolean }): Promise<Buffer> {
    const mask = this.page.frames().map((frame) => frame.locator(PASSWORD_FIELDS));
    if ("fullPage" in area) return this.page.screenshot({ path, fullPage: area.fullPage, mask });
    try {
      return await locate(this.page, area.within).screenshot({ path, mask });
    } catch (failure) {
      throw await this.failed(failure, `${targetCode(area.within)} did not appear within ${this.timeouts.actionMs} ms.`, area.within);
    }
  }

  /**
   * Reads the accessibility tree of the page, or of one element and what it holds, as Playwright writes it, without the
   * locators a snapshot adds.
   *
   * @param within - The one element to read, such as the one just captured; the whole page otherwise.
   * @returns The tree, one element per line.
   * @throws Error when the page cannot be read, for instance while it navigates.
   */
  public async tree(within?: Target): Promise<string> {
    return (within === undefined ? this.page : locate(this.page, within)).ariaSnapshot();
  }

  /**
   * Reads the text the page shows, in its document and in each of its frames: the rendered text, that of the
   * open shadow roots, and the values of the fields but the password fields, which a capture covers.
   *
   * @returns The text, frame after frame, a line per field after that of the document.
   */
  public async shownText(): Promise<string> {
    return (await Promise.all(this.page.frames().map(frameText))).join("\n");
  }

  /**
   * Lists the latest requests of the page.
   *
   * @param limit - Most entries to return.
   * @param assets - Whether to include scripts, styles, images and fonts.
   * @returns The requests, oldest first.
   */
  public network(limit: number, assets: boolean): NetworkEntry[] {
    return this.log.network(limit, assets);
  }

  /**
   * Lists the latest requests of the page, each call that writes with what it sent and what it answered.
   *
   * @param limit - Most entries to return.
   * @param assets - Whether to include scripts, styles, images and fonts.
   * @returns The requests, oldest first.
   */
  public answered(limit: number, assets: boolean): Promise<NetworkEntry[]> {
    return this.log.answered(limit, assets);
  }

  /**
   * Lists the latest console messages and errors of the page.
   *
   * @param limit - Most entries to return.
   * @returns The messages, oldest first.
   */
  public console(limit: number): ConsoleEntry[] {
    return this.log.console(limit);
  }

  private async guard(route: Route): Promise<void> {
    const request = route.request();
    if (!request.isNavigationRequest()) return route.continue();
    let address = new URL(request.url());
    let method = request.method();
    for (let hop = 0; this.allows(address); hop++) {
      if (hop > MAX_REDIRECTS) return route.abort("failed");
      const next = hop === 0 ? {} : { url: address.href, method, ...(method === "GET" ? { postData: "" } : {}) };
      const response = await route.fetch({ ...next, maxRedirects: 0, timeout: this.timeouts.navigationMs }).catch(() => undefined);
      if (response === undefined) return route.abort("connectionfailed");
      const location = response.headers()["location"];
      if (response.status() < 300 || response.status() >= 400 || location === undefined) {
        return hop === 0 ? route.fulfill({ response }) : route.fulfill({ status: 302, headers: { location: address.href } });
      }
      if (response.status() !== 307 && response.status() !== 308) method = "GET";
      address = new URL(location, address);
    }
    this.log.refuse(request);
    return route.abort("aborted");
  }

  private allows(url: URL): boolean {
    return this.scope.origins.has(url.origin);
  }

  /** The error an agent reads when an action or a wait fails: why, then the page as it is now. */
  private async failed(failure: unknown, late: string, target?: Target, match: NameMatch = "exact"): Promise<Error> {
    const reason = await this.reason(failure, late, target, match);
    const page = await this.snapshot().then(
      (snapshot) => `The page is now at ${snapshot.url}:\n${snapshot.page}`,
      (unreadable: unknown) => `The page cannot be read now: ${firstLine(unreadable)}`,
    );
    return new Error(`${reason}\n\n${page}`);
  }

  /** What to say of a role and a name that match no element, when the page shows elements of that role that have no name, or that name with an icon. */
  private async unnamed(target: Target): Promise<string> {
    if (!("role" in target) || target.name === undefined) return "";
    const count = await this.page.getByRole(target.role as Parameters<Page["getByRole"]>[0], { name: /^$/ }).count();
    return count === 0
      ? iconNamed(this.page, target.role, target.name)
      : ` The page shows ${count} ${target.role} without a name: the name of a target is the accessible name, not the text beside it. Use the locator the snapshot gives its line.`;
  }

  /** What to say of a label that matches no element, when one field of the page has it as its accessible name: the target of that field. */
  private async namedField(target: Target): Promise<string> {
    if (!("label" in target)) return "";
    const fields = FIELD_ROLES.map((role) => ({ role, name: target.label, ...(target.within === undefined ? {} : { within: target.within }) }));
    const counts = await Promise.all(fields.map((field) => locate(this.page, field).count()));
    if (counts.reduce((sum, count) => sum + count, 0) !== 1) return "";
    const field = fields[counts.indexOf(1)]!;
    return ` One ${field.role} has this accessible name, though no label of the page is this text alone: use the target ${JSON.stringify(field)}.`;
  }

  private async reason(failure: unknown, late: string, target: Target | undefined, match: NameMatch): Promise<string> {
    if (target === undefined) return failure instanceof errors.TimeoutError ? late : firstLine(failure);
    const code = targetCode(target, match);
    if (failure instanceof errors.TimeoutError) {
      if ((await locate(this.page, target, match).count()) === 0)
        return `${code} matches no element.${await this.unnamed(target)}${await this.namedField(target)}`;
      if (failure.message.includes(NOT_ENABLED))
        return `${code} is disabled: the page does not let it be used as it is now. Find in the page below what must be filled or chosen first; when nothing enables it, leave out what needs it, and say why.`;
      return late;
    }
    if (firstLine(failure).includes(NOT_A_SELECT))
      return `${code} is no select element: its options are elements of the page. Click it to open its list, take a snapshot, then click the option the snapshot shows.`;
    if (firstLine(failure).includes("strict mode violation")) {
      const found = locate(this.page, target, match);
      if (await distinguishable(this.page, target, found)) return `${code} matches more than one element; use a locator that matches one.`;
      return `${code} matches ${await found.count()} elements, and no locator the test charter allows tells them apart: the page gives them no label of their own, no test id, and no row or dialog that holds one alone. This is a defect of testability of the application, not of the test. Leave out what needs one of them, and say why, naming them: the application should give each its own label or a test id.`;
    }
    return firstLine(failure);
  }
}

/** What Playwright writes in the log of an action that waited for a disabled element. */
const NOT_ENABLED = "element is not enabled";

/** What Playwright answers when asked to choose an option of an element that is no `select`, such as a list a library draws. */
const NOT_A_SELECT = "not a <select> element";

function firstLine(failure: unknown): string {
  return (failure instanceof Error ? failure.message : String(failure)).split("\n")[0]!;
}

/** The text a frame shows: that of its document and its shadow roots, then the value of each field but the password fields. */
async function frameText(frame: Frame): Promise<string> {
  const fields = await frame.locator(SHOWN_FIELDS).all();
  const values = await Promise.all(fields.map((field) => field.inputValue()));
  return [await frame.locator(":root").evaluate(renderedText), ...values].join("\n");
}
