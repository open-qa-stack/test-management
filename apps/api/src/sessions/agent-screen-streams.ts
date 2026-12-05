import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Observable, ReplaySubject, takeUntil } from "rxjs";
import type { AgentScreenEvent } from "@open-qa-stack/domain/sessions";
import { Sessions } from "@open-qa-stack/engine";

/** The pages the agents of the sessions drive, as the HTTP server streams them. */
@Injectable()
export class AgentScreenStreams implements OnModuleDestroy {
  readonly #sessions: Sessions;
  /** Replayed, so that a stream subscribed to once the API closes ends at once instead of holding the server open. */
  readonly #closing = new ReplaySubject<void>(1);

  constructor(sessions: Sessions) {
    this.#sessions = sessions;
  }

  /**
   * Follows the pages of a session.
   *
   * @remarks
   * The pages open are recorded whole again as soon as the session is followed, before the stream is subscribed to:
   * what they tell meanwhile waits for the subscription, and is not lost.
   *
   * @param id - The identifier of the session.
   * @returns Its events, which end once its run does or the API closes, and are left when the client leaves.
   * @throws `UnknownSessionError` when the store keeps no session under the identifier.
   */
  async of(id: string): Promise<Observable<AgentScreenEvent>> {
    const waiting: AgentScreenEvent[] = [];
    let told: ((event: AgentScreenEvent) => void) | undefined;
    const leave = await this.#sessions.screen(id, (event) => (told === undefined ? waiting.push(event) : told(event)));
    const followed = new Observable<AgentScreenEvent>((subscriber) => {
      told = (event) => {
        subscriber.next(event);
        if (event.kind === "ended") subscriber.complete();
      };
      for (const event of waiting.splice(0)) told(event);
      return leave;
    });
    return followed.pipe(takeUntil(this.#closing));
  }

  /** Ends every stream, so that the server can close. */
  onModuleDestroy(): void {
    this.#closing.next();
  }
}
