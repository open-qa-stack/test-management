import { stepOf, withStep, type BrowsedPage, type BrowsingEvent, type RecordedStep, type SharedBrowser, type StepAction } from "@open-qa-stack/domain";
import type { SharedPage } from "@open-qa-stack/tools";

/** Who follows a shared browser: called for each event, in order. */
export type BrowsingListener = (event: BrowsingEvent) => void;

/** A recording that runs: when it started, and its steps so far. */
interface RunningRecording {
  readonly id: string;
  readonly startedAt: string;
  steps: RecordedStep[];
}

/**
 * One shared browser while it is open: its page, who follows it, and the recording it keeps.
 *
 * @remarks
 * Every event goes to every follower, in order; a follower that throws stops no other.
 */
export class BrowsingSession {
  readonly #view: Omit<SharedBrowser, "page" | "recording">;
  readonly #uiUrl: string;
  readonly #followers = new Set<BrowsingListener>();
  #page: SharedPage | undefined;
  #where: BrowsedPage;
  #recording: RunningRecording | undefined;

  /**
   * @param view - What it is: its identifier, its application and environment, and when it was opened.
   * @param uiUrl - The address of the user interface it opens.
   */
  constructor(view: Omit<SharedBrowser, "page" | "recording">, uiUrl: string) {
    this.#view = view;
    this.#uiUrl = uiUrl;
    this.#where = { url: uiUrl, title: "" };
  }

  /** The page, once it is opened. */
  get page(): SharedPage {
    return this.#page!;
  }

  /** Gives it its page, once opened, and where it is. */
  opened(page: SharedPage, where: BrowsedPage): void {
    this.#page = page;
    this.#where = where;
  }

  /** @returns What a client is told of it. */
  view(): SharedBrowser {
    const recording = this.#recording;
    return { ...this.#view, page: this.#where, ...(recording === undefined ? {} : { recording: { id: recording.id, startedAt: recording.startedAt } }) };
  }

  /** @returns The recording that runs; none when none does. */
  get recording(): Readonly<RunningRecording> | undefined {
    return this.#recording;
  }

  /** Tells every follower an event. */
  tell(event: BrowsingEvent): void {
    for (const follower of this.#followers)
      try {
        follower(event);
      } catch {
        // A follower that fails is its own concern: the others are told still.
      }
  }

  /**
   * @param listener - Told each event from now on.
   * @returns What stops following.
   */
  follow(listener: BrowsingListener): () => void {
    this.#followers.add(listener);
    return () => this.#followers.delete(listener);
  }

  /** Tells where the page is after a gesture, and adds its step to the recording that runs. */
  moved(where: BrowsedPage, at: string, action: StepAction | undefined): void {
    this.#where = where;
    this.tell({ kind: "moved", page: where });
    const recording = this.#recording;
    if (recording === undefined || action === undefined) return;
    recording.steps = withStep(recording.steps, stepOf(action, where, at, this.#uiUrl));
    this.tell({ kind: "step", step: recording.steps.at(-1)! });
  }

  /** Starts a recording, whose first step opens the page where it is. */
  startRecording(id: string, at: string): void {
    this.#recording = { id, startedAt: at, steps: [] };
    this.moved(this.#where, at, { kind: "open", url: this.#where.url });
  }

  /** Ends the recording that runs. */
  stopRecording(): void {
    this.#recording = undefined;
  }
}
