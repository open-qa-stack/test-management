import { BadRequestException, Body, Controller, Delete, Get, Header, Headers, HttpCode, HttpStatus, Param, Post, Put, Query, Res, Sse } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { endWith, interval, map, merge, type Observable, startWith, takeWhile } from "rxjs";
import { designatedNodeOf, isRecord, SKIPPABLE_STEPS, type Designation, type SkippableStep } from "@open-qa-stack/domain";
import { Sessions } from "@open-qa-stack/engine";
import { AgentScreenStreams } from "./agent-screen-streams.ts";
import { eventIdOf } from "./event-id.ts";
import { EventStreams } from "./event-streams.ts";
import { SessionMessagePipe } from "./session-message.pipe.ts";
import { SessionOpeningPipe } from "./session-opening.pipe.ts";
import { StreamPace } from "./stream-pace.ts";
import type { MessageEvent } from "@nestjs/common";
import type { MessageReceipt, Session, SessionList, SessionMessage, SessionOpening } from "@open-qa-stack/domain/sessions";

/**
 * `GET /sessions`, `GET /sessions/:id`, `GET /sessions/:id/events`, `GET /sessions/:id/screen`, `POST /sessions/:id/screen/designation`, `POST /sessions`, `POST /sessions/:id/messages`,
 * `POST /sessions/:id/resumption`, `POST /sessions/:id/interruption`, `PUT` and `DELETE /sessions/:id/pause`, and `PUT /sessions/:id/skips/:step`: each route is one operation on the
 * sessions, said in HTTP.
 */
@Controller("sessions")
export class SessionsController {
  readonly #sessions: Sessions;
  readonly #streams: EventStreams;
  readonly #pace: StreamPace;
  readonly #adapterHost: HttpAdapterHost;
  readonly #screens: AgentScreenStreams;

  constructor(sessions: Sessions, streams: EventStreams, pace: StreamPace, adapterHost: HttpAdapterHost, screens: AgentScreenStreams) {
    this.#sessions = sessions;
    this.#streams = streams;
    this.#pace = pace;
    this.#adapterHost = adapterHost;
    this.#screens = screens;
  }

  /** @returns Every session, the latest first, which no cache may keep: sessions change while they run. */
  @Get()
  @Header("Cache-Control", "no-store")
  async list(): Promise<SessionList> {
    return { items: await this.#sessions.sessions() };
  }

  /** @returns The session as it is now; an unknown one is answered with `404`. */
  @Get(":id")
  @Header("Cache-Control", "no-store")
  one(@Param("id") id: string): Promise<Session> {
    return this.#sessions.session(id);
  }

  /**
   * Streams the events of a session as server-sent events.
   *
   * @remarks
   * The stream opens on a message without data that bears the identifier it resumes after and the time to
   * wait before reconnecting: a client that named that identifier in the address then resumes from the right
   * event by itself. Each event follows under its identifier. A comment is sent at each heartbeat, which
   * keeps the proxies on the way from cutting a stream that has nothing to say. The stream ends when the
   * events do.
   *
   * @param id - The identifier of the session.
   * @param lastEventId - The `Last-Event-ID` header: the last event a client that reconnects got.
   * @param after - The `after` parameter of the address: the same, for a client that cannot set the header; the header wins.
   * @returns The messages of the stream; an unknown session is answered with `404`, an identifier of event that is none with `400`.
   */
  @Sse(":id/events")
  async events(@Param("id") id: string, @Headers("last-event-id") lastEventId: unknown, @Query("after") after: unknown): Promise<Observable<MessageEvent>> {
    const known = eventIdOf("Last-Event-ID", lastEventId) ?? eventIdOf("after", after) ?? 0;
    const events = this.#streams.of(id, await this.#sessions.events(id, known));
    const messages = events.pipe(
      map((event): MessageEvent => ({ id: String(event.id), data: event })),
      startWith<MessageEvent>({ id: String(known), retry: this.#pace.retryMs }),
      endWith(undefined),
    );
    const heartbeats = interval(this.#pace.heartbeatMs).pipe(map((): MessageEvent => ({ comment: "heartbeat" })));
    return merge(messages, heartbeats).pipe(takeWhile((message): message is MessageEvent => message !== undefined));
  }

  /**
   * Streams the pages the agents of a session drive as server-sent events, while its run goes on in the instance: each
   * event is an object of a kind — page, what rrweb records of the page of an application, or ended. A comment is
   * sent at each heartbeat. The stream ends with the run, at once for a session that ended.
   *
   * @param id - The identifier of the session.
   * @returns The messages of the stream; an unknown session is answered with `404`.
   */
  @Sse(":id/screen")
  async screen(@Param("id") id: string): Promise<Observable<MessageEvent>> {
    const messages = (await this.#screens.of(id)).pipe(
      map((event): MessageEvent => ({ data: event })),
      endWith(undefined),
    );
    const heartbeats = interval(this.#pace.heartbeatMs).pipe(map((): MessageEvent => ({ comment: "heartbeat" })));
    return merge(messages, heartbeats).pipe(takeWhile((message): message is MessageEvent => message !== undefined));
  }

  /**
   * @returns How a test finds the element of a page the agents of a session drive, which a person who follows them
   * designates by its node, to comment on it: `{ application, generation, node }`.
   */
  @Post(":id/screen/designation")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  designate(@Param("id") id: string, @Body() body: unknown): Promise<Designation> {
    const designated = designatedNodeOf(body);
    const application = isRecord(body) ? body["application"] : undefined;
    if (designated === undefined || typeof application !== "string" || application === "")
      throw new BadRequestException(
        "An element of a page of the agents is designated by its application and its node in a generation of the page: give application, generation and node.",
      );
    return this.#sessions.designate(id, application, designated.generation, designated.node);
  }

  /**
   * @returns The session opened, `running` when it started at once and `queued` when it waits its turn,
   * answered with `201` and, as `Location`, where to read it: a reference relative to the address of the
   * request, which holds behind a proxy that serves the API under a prefix. An API that was given no test
   * repository answers `503`.
   */
  @Post()
  async open(@Body(SessionOpeningPipe) opening: SessionOpening, @Res({ passthrough: true }) response: unknown): Promise<Session> {
    const session = await this.#sessions.open(opening);
    this.#adapterHost.httpAdapter.setHeader(response, "Location", `sessions/${encodeURIComponent(session.id)}`);
    return session;
  }

  /**
   * @returns The receipt of the message, answered with `202`: the message is taken, and the stream of the
   * events tells later the agent it reached. An unknown session is answered with `404`, one that no longer
   * goes on with `409`.
   */
  @Post(":id/messages")
  @HttpCode(HttpStatus.ACCEPTED)
  send(@Param("id") id: string, @Body(SessionMessagePipe) message: SessionMessage): Promise<MessageReceipt> {
    return this.#sessions.say(id, message);
  }

  /**
   * Resumes a session that ended with what the person says more to it, which starts a new turn of its work.
   *
   * @returns The session, answered with `202`: `running` when its turn started at once, `queued` when it waits;
   * its stream tells the turn from the message on. An unknown session is answered with `404`, one that goes on
   * with `409`: it takes a message instead. An API that was given no test repository answers `503`.
   */
  @Post(":id/resumption")
  @HttpCode(HttpStatus.ACCEPTED)
  resume(@Param("id") id: string, @Body(SessionMessagePipe) message: SessionMessage): Promise<Session> {
    return this.#sessions.resume(id, message);
  }

  /**
   * Interrupts a session that goes on, answered with `202`: one that waits is interrupted at once, one that
   * runs is asked to stop, and the stream of the events tells when it did. An unknown session is answered
   * with `404`, one that had already ended with `409`.
   */
  @Post(":id/interruption")
  @HttpCode(HttpStatus.ACCEPTED)
  interrupt(@Param("id") id: string): Promise<void> {
    return this.#sessions.interrupt(id);
  }

  /**
   * Holds the agents of a session that goes on between two actions, answered with the session, `paused`: whichever
   * process runs it obeys. An unknown session is answered with `404`, one that ended with `409`.
   */
  @Put(":id/pause")
  @Header("Cache-Control", "no-store")
  pause(@Param("id") id: string): Promise<Session> {
    return this.#sessions.pause(id, true);
  }

  /** Lets the agents of a session that goes on act again, answered with the session. */
  @Delete(":id/pause")
  @Header("Cache-Control", "no-store")
  unpause(@Param("id") id: string): Promise<Session> {
    return this.#sessions.pause(id, false);
  }

  /**
   * Skips a step of a session that goes on, answered with the session, the step among those `skipped`: whichever
   * process runs it stops the step while it runs, or leaves it out when it comes. A step a person may not skip is
   * answered with `400`, an unknown session with `404`, one that ended with `409`.
   */
  @Put(":id/skips/:step")
  @Header("Cache-Control", "no-store")
  skip(@Param("id") id: string, @Param("step") step: string): Promise<Session> {
    if (!SKIPPABLE_STEPS.includes(step as SkippableStep))
      throw new BadRequestException(`The step ${step} cannot be skipped; the steps a person may skip are: ${SKIPPABLE_STEPS.join(", ")}.`);
    return this.#sessions.skip(id, step as SkippableStep);
  }
}
