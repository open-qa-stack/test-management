import type { DesignatedElement } from "../config/types.ts";

/**
 * A browser of the instance a person drives from the console: a page of one application in one environment, which the
 * console shows as it is, live, and acts on through gestures.
 */
export interface SharedBrowser {
  /** Its identifier, a UUID. */
  readonly id: string;
  /** The application it shows. */
  readonly application: string;
  /** The environment of the application it shows. */
  readonly environment: string;
  /** Where its page is now. */
  readonly page: BrowsedPage;
  /** When it was opened, as an ISO 8601 date. */
  readonly openedAt: string;
  /** The recording it keeps, while one runs. */
  readonly recording?: { readonly id: string; readonly startedAt: string };
}

/** Where a page is: its address and its title. */
export interface BrowsedPage {
  readonly url: string;
  readonly title: string;
}

/**
 * What the console is told of a shared browser, in order.
 *
 * @remarks
 * The page is told as its document is recorded by rrweb: a document whole, then each of its changes. Each document whole
 * starts a generation, which numbers its nodes anew: a gesture on a node names the generation it saw, and one of a
 * generation past is refused. The other events tell where the page is after each gesture, each step of a recording,
 * and the end of the browser.
 */
export type BrowsingEvent =
  | { readonly kind: "page"; readonly generation: number; readonly event: unknown }
  | { readonly kind: "moved"; readonly page: BrowsedPage }
  | { readonly kind: "step"; readonly step: RecordedStep }
  | { readonly kind: "closed" };

/** A key a gesture presses, which no text types. */
export const PRESSED_KEYS = [
  "Enter",
  "Tab",
  "Escape",
  "Backspace",
  "Delete",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
] as const;

/** A key a gesture presses. */
export type PressedKey = (typeof PRESSED_KEYS)[number];

/**
 * What a person does on a shared browser: an element they designate, by its node in the generation of the page they
 * saw; a text typed or a key pressed where the page has its focus; a credential of a test account, typed without
 * being seen; what an element shows, which a recording expects; a scroll; or a move of the page.
 */
export type Gesture =
  | { readonly kind: "click"; readonly generation: number; readonly node: number }
  | { readonly kind: "select"; readonly generation: number; readonly node: number; readonly value: string }
  | { readonly kind: "credential"; readonly generation: number; readonly node: number; readonly account: string; readonly field: "username" | "password" }
  | { readonly kind: "expect"; readonly generation: number; readonly node: number }
  | { readonly kind: "type"; readonly text: string }
  | { readonly kind: "press"; readonly key: PressedKey }
  | { readonly kind: "scroll"; readonly x: number; readonly y: number }
  | { readonly kind: "goto"; readonly url: string }
  | { readonly kind: "back" }
  | { readonly kind: "forward" }
  | { readonly kind: "reload" };

/** An element a person designated on a shared browser: where the page is, and how a test finds the element. */
export interface Designation {
  /** Where the page is. */
  readonly page: BrowsedPage;
  /** The element as a test finds it; none when no locator tells it apart. */
  readonly element?: DesignatedElement;
  /** Its locator, as a test writes it; none with no element. */
  readonly code?: string;
}

/** What the agents are shown of a browser of the instance: its application, where its page is, the element designated on it, and what it shows. */
export interface BrowserContext {
  readonly application: string;
  readonly environment: string;
  /** Where the page is. */
  readonly page: BrowsedPage;
  /** The element a person designated on it, when they did: how a test finds it, with nothing when no locator tells it apart. */
  readonly designated?: Omit<Designation, "page">;
  /** What the page shows, as its accessibility tree, with the locator of each element one acts on. */
  readonly snapshot: string;
}

/** Reads, as it is now, the browser of the instance a session was asked from. */
export interface SharedBrowserReader {
  /** What the agents are shown of the browser: its application, where its page is, and what it shows. */
  context(): Promise<BrowserContext>;
  /** A screenshot of what its page shows, a PNG image, the fields of passwords masked. */
  capture(): Promise<Uint8Array>;
}

/** What a step of a recording does. */
export type StepKind = "open" | "goto" | "click" | "fill" | "select" | "type" | "press" | "expect" | "back" | "forward" | "reload";

/**
 * A step of a recording: what the person did, where, and the line of a Playwright test that does the same.
 *
 * @remarks
 * Texts typed in one field one after the other make one step, which fills the field with what it holds then. The value
 * of a password field is never kept, nor that of a credential: the line reads the variable that holds a credential.
 */
export interface RecordedStep {
  /** Its number in the recording, from 1. */
  readonly number: number;
  readonly kind: StepKind;
  /** When it was done, as an ISO 8601 date. */
  readonly at: string;
  /** Where the page was once it was done. */
  readonly page: BrowsedPage;
  /** The locator of the element it acts on, as a test writes it; none for a step on the page itself, or on an element no locator tells apart. */
  readonly locator?: string;
  /** The value it gives: the text a field holds, the option chosen, the key pressed, the address opened; none for a value kept secret. */
  readonly value?: string;
  /** The line of a Playwright test that does the same. */
  readonly code: string;
  /** What the person marked of its value since, when they did. */
  readonly mark?: StepMark;
  /**
   * The application of the tab it was done on, when it is not that of the recording: a run of a test of several
   * applications acts on a tab of each, which its line names, as a journey does.
   */
  readonly application?: string;
}

/**
 * What a person marks of the value of a step of a recording: a secret, which a test reads from a variable and the
 * recording forgets, or a value the tests vary.
 */
export type StepMark = { readonly kind: "secret"; readonly variable: string } | { readonly kind: "varied" };

/** A recording of a navigation: its steps, and the Playwright trace of the browser while it ran. */
export interface Recording {
  /** Its identifier, a UUID. */
  readonly id: string;
  readonly application: string;
  readonly environment: string;
  /** When it started and stopped, as ISO 8601 dates. */
  readonly startedAt: string;
  readonly stoppedAt: string;
  readonly steps: readonly RecordedStep[];
}

/** What a recording replayed on a browser did: the steps done, in order, until the one that could not be, with why. */
export interface Replay {
  /** The browser, where its page is now. */
  readonly browser: SharedBrowser;
  /** How many steps were done, and how many the recording has. */
  readonly replayed: number;
  readonly of: number;
  /** The step that could not be done, and why; none when every step was. */
  readonly failure?: { readonly step: number; readonly reason: string };
}

/** A recording as a list gives it: without its steps, but their number. */
export type RecordingSummary = Omit<Recording, "steps"> & { readonly stepCount: number };
