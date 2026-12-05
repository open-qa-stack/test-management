import { BrowsingRefusedError, type AgentScreenEvent, type Designation } from "@open-qa-stack/domain";
import type { PageWatcher } from "@open-qa-stack/tools";

/** Who follows the pages the agents of a session drive: called for each event, in order. */
export type AgentScreenListener = (event: AgentScreenEvent) => void;

/** The pages of the run of one session, and who follows them. */
/** A page of an application the agents of a session drive. */
interface ScreenPage {
  readonly recordAgain: () => Promise<void>;
  readonly designate: (generation: number, node: number) => Promise<Designation>;
}

interface Screen {
  readonly followers: Set<AgentScreenListener>;
  /** How to have the page of each application record its document whole again, and tell how a test finds one of its elements. */
  readonly pages: Map<string, ScreenPage>;
}

/**
 * The pages the agents of the sessions this process runs drive, as a person follows them: in memory, as the runs are.
 *
 * @remarks
 * A follower who comes while a page is open has it recorded whole again, so that it sees the page from where it is.
 * Events no one follows are dropped. The end of a run is told to its followers, who are then forgotten.
 */
export class AgentScreens {
  readonly #screens = new Map<string, Screen>();

  /**
   * @param session - The identifier of the session whose run starts.
   * @returns What its browser tools tell the pages they open, and what rrweb records of them.
   */
  watcher(session: string): PageWatcher {
    const screen = this.#screen(session);
    return {
      opened: (application, recordAgain, designate) => void screen.pages.set(application, { recordAgain, designate }),
      told: (application, event, generation) => tell(screen, { kind: "page", application, generation, event }),
    };
  }

  /**
   * Follows the pages of a session, from the page of each application whole again.
   *
   * @param session - The identifier of the session.
   * @param listener - Who is told.
   * @returns What stops following.
   */
  async follow(session: string, listener: AgentScreenListener): Promise<() => void> {
    const screen = this.#screen(session);
    screen.followers.add(listener);
    // A page the run closed since has nothing to record again.
    for (const { recordAgain } of screen.pages.values()) await recordAgain().catch(() => undefined);
    return () => {
      screen.followers.delete(listener);
      if (screen.followers.size === 0 && screen.pages.size === 0 && this.#screens.get(session) === screen) this.#screens.delete(session);
    };
  }

  /**
   * Tells how a test finds an element of a page the agents of a session drive, designated by a person who follows it.
   *
   * @param session - The identifier of the session.
   * @param application - The application of the page.
   * @param generation - The generation of the document the person saw.
   * @param node - The node of the element in that document.
   * @returns Where the page is, with the element and its locator when a locator tells it apart.
   * @throws {@link BrowsingRefusedError} when the agents have no page of the application open here, the person saw a
   * document past, or the element is no longer on the page.
   */
  async designate(session: string, application: string, generation: number, node: number): Promise<Designation> {
    const page = this.#screens.get(session)?.pages.get(application);
    if (page === undefined)
      throw new BrowsingRefusedError(`The agents have no page of ${application} open here: designate an element of the page they drive now.`);
    return page.designate(generation, node);
  }

  /** Tells the followers of a session that its run ended, and forgets its pages. */
  end(session: string): void {
    const screen = this.#screens.get(session);
    if (screen === undefined) return;
    this.#screens.delete(session);
    tell(screen, { kind: "ended" });
    screen.followers.clear();
  }

  /** The screen of a session, made at its first use. */
  #screen(session: string): Screen {
    let screen = this.#screens.get(session);
    if (screen === undefined) {
      screen = { followers: new Set(), pages: new Map() };
      this.#screens.set(session, screen);
    }
    return screen;
  }
}

/** Tells each follower of a screen an event; one that fails does not keep the others from it. */
function tell(screen: Screen, event: AgentScreenEvent): void {
  for (const follower of screen.followers) {
    try {
      follower(event);
    } catch {
      // A follower that fails is the business of whoever follows.
    }
  }
}
