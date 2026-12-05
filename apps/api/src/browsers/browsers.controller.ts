import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post, Sse } from "@nestjs/common";
import { endWith, interval, map, merge, type Observable, takeWhile } from "rxjs";
import { designatedNodeOf, gestureOf, isRecord } from "@open-qa-stack/domain";
import { SharedBrowsers } from "@open-qa-stack/engine";
import { StreamPace } from "../sessions/stream-pace.ts";
import { BrowserStreams } from "./browser-streams.ts";
import type { MessageEvent } from "@nestjs/common";
import type { Designation, Recording, Replay, SharedBrowser } from "@open-qa-stack/domain/sessions";

/** What a gesture the console sends is, for a body that is none. */
const GESTURE = "A gesture is an object of a kind: click, select or credential on a generation and a node; type, press, scroll, goto, back, forward or reload.";

/**
 * `GET /browsers`, `POST /browsers`, `GET /browsers/:id/events`, `POST /browsers/:id/gestures`, `POST /browsers/:id/designation`, `POST /browsers/:id/recording`,
 * `DELETE /browsers/:id/recording` and `DELETE /browsers/:id`: the operations on the browsers of the instance a person
 * drives from the console, said in HTTP.
 */
@Controller("browsers")
export class BrowsersController {
  readonly #browsers: SharedBrowsers;
  readonly #streams: BrowserStreams;
  readonly #pace: StreamPace;

  constructor(browsers: SharedBrowsers, streams: BrowserStreams, pace: StreamPace) {
    this.#browsers = browsers;
    this.#streams = streams;
    this.#pace = pace;
  }

  /** @returns The browsers open, the first opened first, which no cache may keep. */
  @Get()
  @Header("Cache-Control", "no-store")
  list(): SharedBrowser[] {
    return this.#browsers.list();
  }

  /** @returns The browser opened on the user interface of the application in the environment the body names, its page loaded. */
  @Post()
  @Header("Cache-Control", "no-store")
  open(@Body() body: unknown): Promise<SharedBrowser> {
    const { application, environment } = isRecord(body) ? body : {};
    if (typeof application !== "string" || typeof environment !== "string")
      throw new BadRequestException("A browser opens on an application and one of its environments: give application and environment, each a text.");
    return this.#browsers.open(application, environment);
  }

  /**
   * Streams what a browser shows as server-sent events, from its page whole: each event is an object of a kind — page,
   * moved, step or closed. A comment is sent at each heartbeat, which keeps the proxies on the way from cutting a stream
   * that has nothing to say. The stream ends once the browser closes.
   *
   * @returns The messages of the stream; a browser not open is answered with `404`.
   */
  @Sse(":id/events")
  async events(@Param("id") id: string): Promise<Observable<MessageEvent>> {
    const messages = (await this.#streams.of(id)).pipe(
      map((event): MessageEvent => ({ data: event })),
      endWith(undefined),
    );
    const heartbeats = interval(this.#pace.heartbeatMs).pipe(map((): MessageEvent => ({ comment: "heartbeat" })));
    return merge(messages, heartbeats).pipe(takeWhile((message): message is MessageEvent => message !== undefined));
  }

  /** @returns The browser once the gesture of the body is done, where its page is now. */
  @Post(":id/gestures")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  act(@Param("id") id: string, @Body() body: unknown): Promise<SharedBrowser> {
    const gesture = gestureOf(body);
    if (gesture === undefined) throw new BadRequestException(GESTURE);
    return this.#browsers.act(id, gesture);
  }

  /** @returns How a test finds the element of the body, which nothing is done to. */
  @Post(":id/designation")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  designate(@Param("id") id: string, @Body() body: unknown): Promise<Designation> {
    const designated = designatedNodeOf(body);
    if (designated === undefined)
      throw new BadRequestException("An element is designated by its node in a generation of the page: give generation and node, each a whole number from 0.");
    return this.#browsers.designate(id, designated.generation, designated.node);
  }

  /** @returns The browser, with the recording it starts. */
  @Post(":id/recording")
  @Header("Cache-Control", "no-store")
  startRecording(@Param("id") id: string): Promise<SharedBrowser> {
    return this.#browsers.startRecording(id);
  }

  /** @returns The recording the browser stops, as it is kept. */
  @Delete(":id/recording")
  @Header("Cache-Control", "no-store")
  stopRecording(@Param("id") id: string): Promise<Recording> {
    return this.#browsers.stopRecording(id);
  }

  /** @returns The steps of the recording of the body replayed on the browser, until one that cannot be done, with why. */
  @Post(":id/replay")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  replay(@Param("id") id: string, @Body() body: unknown): Promise<Replay> {
    const recording = isRecord(body) ? body["recording"] : undefined;
    if (typeof recording !== "string" || recording === "") throw new BadRequestException("Give the recording to replay: its identifier, as recording.");
    return this.#browsers.replay(id, recording);
  }

  /** Closes a browser, keeping the recording that runs. */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  close(@Param("id") id: string): Promise<void> {
    return this.#browsers.close(id);
  }
}
