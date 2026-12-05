import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";
import { firstValueFrom, toArray } from "rxjs";
import type { Block, BrowsingEvent, Designation, Problem, Recording, RecordingSummary, Replay, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { SharedBrowsers } from "@open-qa-stack/engine";
import { testSite, type TestSite } from "@open-qa-stack/testing";
import { fixtureConfig } from "@open-qa-stack/testing/fixture-repository";
import { BrowserStreams } from "../src/browsers/browser-streams.ts";
import { sessionsApi, type TestApi } from "./support/sessions-api.ts";

/** An event a browser told, as the stream of the API sends it. */
type Told = BrowsingEvent & { readonly event?: { readonly type?: number; readonly data?: { readonly node?: unknown } } };

/**
 * Reads the server-sent events of a stream as they come.
 *
 * @returns What waits for the next event that meets a test, and what tells whether the stream ended.
 */
function streamOf(response: Response) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  const told: Told[] = [];
  let text = "";
  let ended = false;
  const read = async (): Promise<void> => {
    const { value, done } = await reader.read();
    if (done) {
      ended = true;
      return;
    }
    text += value;
    const blocks = text.split("\n\n");
    text = blocks.pop()!;
    for (const block of blocks) for (const line of block.split("\n")) if (line.startsWith("data:")) told.push(JSON.parse(line.slice("data:".length)) as Told);
  };
  return {
    told,
    /** Waits for an event that meets the test, from the one at the index given. */
    async next(meets: (event: Told) => boolean, from = 0): Promise<Told> {
      for (;;) {
        const found = told.slice(from).find(meets);
        if (found !== undefined) return found;
        if (ended) throw new Error("The stream ended first.");
        await read();
      }
    },
    /** Waits for the end of the stream. */
    async end(): Promise<void> {
      while (!ended) await read();
    },
  };
}

/** The node rrweb gave the first element of a tag in a document whole. */
function nodeOf(snapshot: Told, tag: string): number {
  let found: number | undefined;
  const walk = (node: { tagName?: string; id?: number; childNodes?: unknown[] }) => {
    if (found === undefined && node.tagName === tag) found = node.id;
    for (const child of node.childNodes ?? []) walk(child as typeof node);
  };
  walk(snapshot.event!.data!.node as never);
  return found!;
}

describe("the browsers of the instance, over HTTP", () => {
  let site: TestSite;
  let repository: string;
  let api: TestApi;
  beforeAll(async () => {
    site = await testSite({ "/": '<h1>Shop</h1><input aria-label="User"><button onclick="void 0">Ask</button>' });
    repository = mkdtempSync(join(tmpdir(), "oqas-api-browsers-"));
    const applications = [
      {
        id: "shop",
        name: "Shop",
        type: "web",
        authentication: { method: "form", accounts: [{ name: "agent", usernameEnv: "SHOP_USER", passwordEnv: "SHOP_PASSWORD" }] },
        environments: [{ name: "local", uiUrl: `${site.origin}/` }],
      },
    ];
    writeFileSync(join(repository, "oqas.json"), fixtureConfig("http://127.0.0.1:9/v1", site.origin, { applications, knowledge: [] }));
    api = await sessionsApi({
      database: `sqlite:${join(repository, "instance.db")}`,
      repository,
      runs: { env: { SHOP_USER: "max" } },
      pace: { heartbeatMs: 20, retryMs: 1500 },
    });
  });
  afterAll(async () => {
    await api.close();
    await site.close();
    rmSync(repository, { recursive: true, force: true });
  });

  const sent = (path: string, method: string, body?: unknown) =>
    fetch(`${api.url}${path}`, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });

  /** The status of an answer refused, the code of its problem and what it says. */
  const problem = async (response: Promise<Response>) => {
    const answer = await response;
    const { code, detail } = (await answer.json()) as Problem;
    return [answer.status, code, detail];
  };

  it("open on an application, are shown live, acted on, recorded, and closed", async () => {
    const none = await fetch(`${api.url}/browsers`);
    assert.deepEqual([none.status, none.headers.get("cache-control"), await none.json()], [200, "no-store", []]);
    const opened = await sent("/browsers", "POST", { application: "shop", environment: "local" });
    const browser = (await opened.json()) as SharedBrowser;
    assert.deepEqual([opened.status, browser.application, browser.page], [201, "shop", { url: `${site.origin}/`, title: "/" }]);
    assert.deepEqual(
      ((await (await fetch(`${api.url}/browsers`)).json()) as SharedBrowser[]).map(({ id }) => id),
      [browser.id],
    );

    const response = await fetch(`${api.url}/browsers/${browser.id}/events`);
    assert.equal(response.headers.get("content-type"), "text/event-stream");
    const stream = streamOf(response);
    const whole = await stream.next((told) => told.kind === "page" && told.event?.type === 2);
    const recording = (await (await sent(`/browsers/${browser.id}/recording`, "POST")).json()) as SharedBrowser;
    assert.equal(typeof recording.recording?.id, "string");

    const generation = (whole as Extract<BrowsingEvent, { kind: "page" }>).generation;
    const designated = await sent(`/browsers/${browser.id}/designation`, "POST", { generation, node: nodeOf(whole, "button") });
    assert.deepEqual([designated.status, ((await designated.json()) as Designation).code], [200, 'page.getByRole("button", { name: "Ask", exact: true })']);
    const clicked = await sent(`/browsers/${browser.id}/gestures`, "POST", { kind: "click", generation, node: nodeOf(whole, "button") });
    assert.equal(clicked.status, 200);
    await sent(`/browsers/${browser.id}/gestures`, "POST", {
      kind: "credential",
      generation,
      node: nodeOf(whole, "input"),
      account: "agent",
      field: "username",
    });
    const step = await stream.next((told) => told.kind === "step" && told.step.number === 3);
    assert.equal(
      (step as Extract<BrowsingEvent, { kind: "step" }>).step.code,
      'await page.getByRole("textbox", { name: "User", exact: true }).fill(process.env.SHOP_USER!);',
    );

    const stopped = await sent(`/browsers/${browser.id}/recording`, "DELETE");
    const kept = (await stopped.json()) as Recording;
    assert.deepEqual([stopped.status, kept.steps.map(({ kind }) => kind)], [200, ["open", "click", "fill"]]);
    assert.deepEqual(
      ((await (await fetch(`${api.url}/recordings`)).json()) as RecordingSummary[]).map(({ id, stepCount }) => [id, stepCount]),
      [[kept.id, 3]],
    );
    assert.deepEqual(((await (await fetch(`${api.url}/recordings/${kept.id}`)).json()) as Recording).steps, kept.steps);
    const trace = await fetch(`${api.url}/recordings/${kept.id}/trace`);
    assert.deepEqual([trace.status, trace.headers.get("content-type"), (await trace.arrayBuffer()).byteLength > 0], [200, "application/zip", true]);
    const marked = await sent(`/recordings/${kept.id}/steps/3/marking`, "PUT", { kind: "secret", variable: "SHOP_LOGIN" });
    assert.deepEqual(
      [marked.status, ((await marked.json()) as Recording).steps[2]?.code],
      [200, 'await page.getByRole("textbox", { name: "User", exact: true }).fill(process.env.SHOP_LOGIN!);'],
    );
    const statuses = await Promise.all(
      [
        sent(`/recordings/${kept.id}/steps/3/marking`, "DELETE"),
        sent(`/recordings/${kept.id}/steps/2/marking`, "PUT", { kind: "varied" }),
        sent(`/recordings/${kept.id}/steps/0/marking`, "DELETE"),
        sent(`/recordings/${kept.id}/steps/3/marking`, "PUT", { kind: "secret", variable: "login" }),
        sent("/recordings/nope/steps/1/marking", "DELETE"),
      ].map(async (response) => (await response).status),
    );
    assert.deepEqual(statuses, [422, 422, 400, 400, 404]);
    const replayed = await sent(`/browsers/${browser.id}/replay`, "POST", { recording: kept.id });
    assert.deepEqual(
      [replayed.status, replayed.headers.get("cache-control"), { ...((await replayed.json()) as Replay), browser: undefined }],
      [
        200,
        "no-store",
        {
          browser: undefined,
          replayed: 2,
          of: 3,
          failure: { step: 3, reason: "The variable SHOP_LOGIN is not set: give it its value in the settings, then replay." },
        },
      ],
    );
    assert.equal((await sent(`/browsers/${browser.id}/replay`, "POST", { recording: "" })).status, 400);
    assert.equal((await sent(`/browsers/${browser.id}/replay`, "POST", ["r"])).status, 400);
    const cut = await sent(`/recordings/${kept.id}/steps/2`, "DELETE");
    assert.deepEqual([cut.status, ((await cut.json()) as Recording).steps.map(({ kind }) => kind)], [200, ["open", "fill"]]);
    assert.deepEqual(
      await Promise.all(
        [sent(`/recordings/${kept.id}/steps/9`, "DELETE"), sent(`/recordings/${kept.id}/steps/x`, "DELETE"), sent("/recordings/nope/steps/1", "DELETE")].map(
          async (response) => (await response).status,
        ),
      ),
      [422, 400, 404],
    );

    // A block is made of the recording once the test repository is one git commits to.
    const block = (title?: unknown) => sent(`/recordings/${kept.id}/block`, "POST", title === undefined ? {} : { title });
    assert.deepEqual((await problem(block("Sign in"))).slice(0, 2), [422, "browsing_refused"]);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: repository });
    git("init", "-q", "-b", "main");
    git("-c", "user.name=Tester", "-c", "user.email=tester@example.com", "commit", "-q", "--allow-empty", "-m", "test: start");
    git("config", "user.name", "Tester");
    git("config", "user.email", "tester@example.com");
    const made = await block("Sign in");
    assert.deepEqual([made.status, ((await made.json()) as Block).path], [201, "apps/shop/blocks/sign-in.ts"]);
    assert.deepEqual(
      await Promise.all(
        [block(), sent(`/recordings/${kept.id}/block`, "POST", ["Sign in"]), block("2 ways"), sent("/recordings/nope/block", "POST", { title: "Sign in" })].map(
          async (response) => (await response).status,
        ),
      ),
      [400, 400, 422, 404],
    );

    assert.equal((await sent(`/browsers/${browser.id}`, "DELETE")).status, 204);
    await stream.end();
    assert.deepEqual(stream.told.at(-1), { kind: "closed" });
  });

  it("refuse what is no request of a browser, a browser not open, a recording not kept and a gesture that cannot be done", async () => {
    assert.deepEqual((await problem(sent("/browsers", "POST", { application: "shop" }))).slice(0, 2), [400, "invalid_request"]);
    assert.deepEqual((await problem(sent("/browsers", "POST", ["shop", "local"]))).slice(0, 2), [400, "invalid_request"]);
    assert.deepEqual(await problem(sent("/browsers", "POST", { application: "desk", environment: "local" })), [
      422,
      "browsing_refused",
      "The configuration in force declares no application desk: choose one it declares.",
    ]);
    assert.deepEqual(await problem(sent("/browsers/nope/recording", "POST")), [
      404,
      "unknown_browser",
      "No browser of the instance is open under nope: it was closed, or the instance started again. List the browsers open with GET /browsers.",
    ]);
    assert.deepEqual(await problem(fetch(`${api.url}/recordings/nope`)), [
      404,
      "unknown_recording",
      "The instance keeps no recording under nope. List them with GET /recordings.",
    ]);
    const browser = (await (await sent("/browsers", "POST", { application: "shop", environment: "local" })).json()) as SharedBrowser;
    assert.deepEqual((await problem(sent(`/browsers/${browser.id}/gestures`, "POST", { kind: "jump" }))).slice(0, 2), [400, "invalid_request"]);
    assert.deepEqual((await problem(sent(`/browsers/${browser.id}/designation`, "POST", { node: 1 }))).slice(0, 2), [400, "invalid_request"]);
    assert.deepEqual(await problem(sent(`/browsers/${browser.id}/gestures`, "POST", { kind: "click", generation: 9, node: 1 })), [
      422,
      "browsing_refused",
      "The page changed since it was shown: act on it again as it is now.",
    ]);
    await sent(`/browsers/${browser.id}`, "DELETE");
  });
});

describe("the streams of the browsers", () => {
  it("keep what a browser tells before they are subscribed to, end once it closes, and close the browsers with the API", async () => {
    const left: string[] = [];
    const browsers = {
      follow: async (id: string, listener: (event: BrowsingEvent) => void) => {
        listener({ kind: "moved", page: { url: "http://x/", title: id } });
        setTimeout(() => listener({ kind: "closed" }), 0);
        return () => left.push(id);
      },
      closeAll: async () => {
        throw new Error("Chromium is gone");
      },
    } as unknown as SharedBrowsers;
    const streams = new BrowserStreams(browsers);
    assert.deepEqual(await firstValueFrom((await streams.of("b")).pipe(toArray())), [
      { kind: "moved", page: { url: "http://x/", title: "b" } },
      { kind: "closed" },
    ]);
    assert.deepEqual(left, ["b"]);
    // A browser that does not close is logged, and does not keep the API from stopping.
    await streams.onModuleDestroy();
    await new BrowserStreams({ closeAll: () => Promise.reject("gone") } as unknown as SharedBrowsers).onModuleDestroy();
    assert.deepEqual(await firstValueFrom((await streams.of("c")).pipe(toArray())), []);
  });
});
