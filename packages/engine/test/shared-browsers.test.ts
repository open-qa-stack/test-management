import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, it } from "vitest";
import {
  BrowsingRefusedError,
  UnknownBrowserError,
  UnknownRecordingError,
  type BrowsedPage,
  type BrowsingEvent,
  type Given,
  type OqasConfig,
  type Recording,
  type RecordingStorePort,
  type RecordedStep,
  type ReplayAction,
  type TracedAction,
} from "@open-qa-stack/domain";
import type { SharedPageListener, SharedPages } from "@open-qa-stack/tools";
import { SharedBrowsers } from "../src/index.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";

const UI = "http://localhost:3000/";
const ASK = 'page.getByRole("button", { name: "Ask", exact: true })';
const CITY = 'page.getByLabel("City", { exact: true })';

/** A configuration with a shop of two environments, one without a user interface, a desk without accounts, and a back office of another environment. */
const DOCUMENT = {
  formatVersion: 1,
  applications: [
    {
      id: "shop",
      name: "Shop",
      type: "web",
      authentication: { method: "form", accounts: [{ name: "agent", usernameEnv: "SHOP_USER", passwordEnv: "SHOP_PASSWORD" }] },
      environments: [{ name: "local", uiUrl: UI }, { name: "api-only" }],
    },
    { id: "desk", name: "Desk", type: "web", authentication: { method: "none" }, environments: [{ name: "local", uiUrl: "http://localhost:3001/" }] },
    {
      id: "back-office",
      name: "Back office",
      type: "web",
      authentication: { method: "none" },
      environments: [{ name: "staging", uiUrl: "http://localhost:3002/" }],
    },
  ],
  repository: { stateDir: ".state" },
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as OqasConfig;

/** What the fake page was asked, in order. */
let asked: string[];

/** A page that does what it is asked as a page of the shop would, and tells it. */
function fakePage(listener: SharedPageListener) {
  let where: BrowsedPage = { url: UI, title: "Shop" };
  const acted = (locator?: string) => ({ page: where, ...(locator === undefined ? {} : { locator }) });
  return {
    where: async () => where,
    resync: async () => {
      asked.push("resync");
      listener({ type: 4, data: { href: where.url } }, 2);
    },
    click: async (generation: number, node: number) => {
      asked.push(`click ${generation}/${node}`);
      if (node === 0) throw new BrowsingRefusedError("That element is no longer on the page: act on it again as it is now.");
      return acted(node === 1 ? ASK : undefined);
    },
    select: async (_generation: number, _node: number, value: string) => (asked.push(`select ${value}`), acted('page.getByLabel("Kind")')),
    fill: async (_generation: number, _node: number, value: string) => (asked.push(`fill ${value}`), acted(CITY)),
    type: async (text: string) => (
      asked.push(`type ${text}`),
      text === "?" ? { page: where } : { ...acted(CITY), ...(text === "secret" ? {} : { value: `Ly${text}` }) }
    ),
    press: async (key: string) => (asked.push(`press ${key}`), acted()),
    scroll: async (x: number, y: number) => void asked.push(`scroll ${x},${y}`),
    goto: async (url: string) => {
      asked.push(`goto ${url}`);
      where = { url: new URL(url, UI).href, title: "Second" };
      return acted();
    },
    history: async (move: string) => (asked.push(move), acted()),
    replay: async (action: ReplayAction, valueOf: (given: Given) => string, tab?: string) => {
      if (action.kind === "press") throw new Error("The browser crashed.");
      if (action.kind === "click" && "name" in action.element && action.element.name === "Gone")
        throw new BrowsingRefusedError("The step could not be replayed: no such element.");
      asked.push(`replay ${action.kind}${action.kind === "fill" ? ` ${valueOf(action.value)}` : ""}${tab === undefined ? "" : ` on ${tab}`}`);
      return tab === undefined ? where : { url: tab, title: "Tab" };
    },
    closeTabs: async () => void asked.push("tabs closed"),
    designate: async (generation: number, node: number) => (
      asked.push(`designate ${generation}/${node}`),
      { page: where, element: { role: "button", name: "Ask" }, code: ASK }
    ),
    snapshot: async () => (asked.push("snapshot"), '- button "Ask"'),
    capture: async () => (asked.push("capture"), Uint8Array.of(1)),
    expectation: async (generation: number, node: number) => (
      asked.push(`expect ${generation}/${node}`),
      node === 2 ? { page: where, shown: undefined } : { page: where, locator: ASK, shown: { text: "Ask" } }
    ),
    startTrace: async () => void asked.push("trace"),
    stopTrace: async (path: string) => {
      asked.push("trace stopped");
      writeFileSync(path, "zip");
    },
    close: async () => void asked.push("close"),
  };
}

/** The pages of the instance, faked, and whether their browser was closed. */
function fakePages(): SharedPages & { closed: boolean } {
  const pages = {
    closed: false,
    open: async (uiUrl: string, listener: SharedPageListener) => {
      asked.push(`open ${uiUrl}`);
      listener({ type: 4, data: { href: uiUrl } }, 1);
      return fakePage(listener);
    },
    close: async () => {
      pages.closed = true;
    },
  };
  return pages as unknown as SharedPages & { closed: boolean };
}

/** Recordings kept in memory. */
function memoryRecordings(): RecordingStorePort & { kept: Recording[] } {
  const kept: Recording[] = [];
  return {
    kept,
    add: async (recording) => void kept.push(recording),
    list: async () => kept.map(({ steps, ...summary }) => ({ ...summary, stepCount: steps.length })),
    get: async (id) => kept.find((recording) => recording.id === id),
    replaceSteps: async (id, steps) => {
      const index = kept.findIndex((recording) => recording.id === id);
      kept[index] = { ...kept[index]!, steps: [...steps] };
    },
  };
}

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

let configuration: MemoryConfigurationStore;
let recordings: ReturnType<typeof memoryRecordings>;
let pages: ReturnType<typeof fakePages>;
let root: string;
let ids: number;

/** The shared browsers of an instance, on a test repository of its own, with the environment given and the actions its traces hold. */
function browsersOf(
  env: Readonly<Record<string, string | undefined>> = { SHOP_USER: "max", SHOP_PASSWORD: "p@ss" },
  withRepository = true,
  traced?: readonly TracedAction[],
) {
  return new SharedBrowsers({
    ...(traced === undefined ? {} : { readTrace: async () => [...traced] }),
    repository: withRepository ? root : undefined,
    configuration,
    recordings,
    env: { current: async () => env },
    pages,
    newId: () => `id-${++ids}`,
    now: () => new Date("2026-12-05T01:00:00.000Z"),
  });
}

beforeEach(async () => {
  asked = [];
  ids = 0;
  configuration = new MemoryConfigurationStore();
  await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
  recordings = memoryRecordings();
  pages = fakePages();
  root = mkdtempSync(join(tmpdir(), "oqas-shared-browsers-"));
  roots.push(root);
});

describe("the browsers of the instance a person drives", () => {
  it("open on the user interface of an application in an environment, and are listed while open", async () => {
    const browsers = browsersOf();
    const opened = await browsers.open("shop", "local");
    assert.deepEqual(opened, { id: "id-1", application: "shop", environment: "local", openedAt: "2026-12-05T01:00:00.000Z", page: { url: UI, title: "Shop" } });
    assert.deepEqual(asked, [`open ${UI}`]);
    assert.deepEqual(browsers.list(), [opened]);
    // Without a clock and identifiers of its own, a browser is given a random identifier and the time it is opened.
    const before = Date.now();
    const own = await new SharedBrowsers({ repository: root, configuration, recordings, env: { current: async () => ({}) }, pages }).open("desk", "local");
    assert.match(own.id, /^[0-9a-f-]{36}$/);
    assert.ok(Date.parse(own.openedAt) >= before);
  });

  it("are refused for an application, an environment or a user interface the configuration does not declare", async () => {
    const browsers = browsersOf();
    await assert.rejects(
      browsers.open("billing", "local"),
      (error) => error instanceof BrowsingRefusedError && /declares no application billing/.test(error.message),
    );
    await assert.rejects(browsers.open("shop", "prod"), /shop has no environment prod: choose one of local, api-only\./);
    await assert.rejects(browsers.open("shop", "api-only"), /shop has no user interface in api-only/);
    await assert.rejects(
      new SharedBrowsers({
        repository: root,
        configuration: { inForce: async () => undefined, revisions: async () => [] },
        recordings,
        env: { current: async () => ({}) },
      }).open("shop", "local"),
      /declares no application shop/,
    );
  });

  it("tell a follower the page whole, then each event, until it leaves or the browser closes", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    const told: BrowsingEvent[] = [];
    const leave = await browsers.follow(id, (event) => told.push(event));
    await browsers.follow(id, () => {
      throw new Error("A follower that fails.");
    });
    assert.deepEqual(told.slice(0, 1), [{ kind: "page", generation: 2, event: { type: 4, data: { href: UI } } }]);
    await browsers.act(id, { kind: "press", key: "Enter" });
    assert.deepEqual(told.at(-1), { kind: "moved", page: { url: UI, title: "Shop" } });
    leave();
    const after: BrowsingEvent[] = [];
    await browsers.follow(id, (event) => after.push(event));
    const count = told.length;
    await browsers.close(id);
    assert.equal(told.length, count);
    assert.deepEqual(after.at(-1), { kind: "closed" });
    assert.deepEqual(browsers.list(), []);
    await assert.rejects(browsers.act(id, { kind: "back" }), (error) => error instanceof UnknownBrowserError);
    await assert.rejects(
      browsers.follow("nope", () => undefined),
      UnknownBrowserError,
    );
  });

  it("do each gesture on the page, a credential read from its variable", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    await browsers.act(id, { kind: "click", generation: 1, node: 1 });
    await browsers.act(id, { kind: "select", generation: 1, node: 2, value: "car" });
    await browsers.act(id, { kind: "credential", generation: 1, node: 3, account: "agent", field: "password" });
    await browsers.act(id, { kind: "credential", generation: 1, node: 3, account: "agent", field: "username" });
    await browsers.act(id, { kind: "type", text: "on" });
    await browsers.act(id, { kind: "scroll", x: 0, y: 200 });
    for (const kind of ["back", "forward", "reload"] as const) await browsers.act(id, { kind });
    assert.deepEqual((await browsers.act(id, { kind: "goto", url: "/second" })).page, { url: "http://localhost:3000/second", title: "Second" });
    assert.deepEqual(asked.slice(1), [
      "click 1/1",
      "select car",
      "fill p@ss",
      "fill max",
      "type on",
      "scroll 0,200",
      "back",
      "forward",
      "reload",
      "goto /second",
    ]);
  });

  it("tell how a test finds an element a person designated, and do nothing to it", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    assert.deepEqual(await browsers.designate(id, 1, 1), { page: { url: UI, title: "Shop" }, element: { role: "button", name: "Ask" }, code: ASK });
    assert.deepEqual(asked.slice(1), ["designate 1/1"]);
    await assert.rejects(browsers.designate("nope", 1, 1), UnknownBrowserError);
  });

  it("tell the agents a browser is asked from: its application, its page, the element designated, and what the page shows", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    const shown = { application: "shop", environment: "local", page: { url: UI, title: "Shop" }, snapshot: '- button "Ask"' };
    assert.deepEqual(await browsers.context(id), shown);
    assert.deepEqual(await browsers.context(id, { generation: 1, node: 1 }), {
      ...shown,
      designated: { element: { role: "button", name: "Ask" }, code: ASK },
    });
    assert.deepEqual(asked.slice(1), ["snapshot", "designate 1/1", "snapshot"]);
    await assert.rejects(browsers.context("nope"), UnknownBrowserError);
    // Its screenshot shows the agents what the page shows.
    assert.deepEqual(await browsers.capture(id), Uint8Array.of(1));
    await assert.rejects(browsers.capture("nope"), UnknownBrowserError);
  });

  it("refuse a credential of an account the application does not declare, or one whose variable is not set, and a gesture the page refuses", async () => {
    const browsers = browsersOf({ SHOP_USER: "max" });
    const shop = await browsers.open("shop", "local");
    await assert.rejects(
      browsers.act(shop.id, { kind: "credential", generation: 1, node: 3, account: "admin", field: "password" }),
      /shop has no test account admin: choose one of agent\./,
    );
    await assert.rejects(
      browsers.act(shop.id, { kind: "credential", generation: 1, node: 3, account: "agent", field: "password" }),
      /The variable SHOP_PASSWORD is not set/,
    );
    await assert.rejects(browsers.act(shop.id, { kind: "click", generation: 1, node: 0 }), /no longer on the page/);
    const desk = await browsers.open("desk", "local");
    await assert.rejects(
      browsers.act(desk.id, { kind: "credential", generation: 1, node: 3, account: "agent", field: "password" }),
      /desk has no test account agent: choose one of its accounts, once the configuration declares some\./,
    );
  });

  it("record the steps of a navigation from the page where it starts, keep them with the trace once stopped, and give them back", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    const told: BrowsingEvent[] = [];
    await browsers.follow(id, (event) => told.push(event));
    const recording = await browsers.startRecording(id);
    assert.deepEqual(recording.recording, { id: "id-2", startedAt: "2026-12-05T01:00:00.000Z" });
    await assert.rejects(browsers.startRecording(id), /records already/);
    await browsers.act(id, { kind: "click", generation: 1, node: 1 });
    await browsers.act(id, { kind: "click", generation: 1, node: 5 });
    await browsers.act(id, { kind: "type", text: "o" });
    await browsers.act(id, { kind: "type", text: "on" });
    await browsers.act(id, { kind: "type", text: "secret" });
    await browsers.act(id, { kind: "type", text: "?" });
    await browsers.act(id, { kind: "scroll", x: 0, y: 10 });
    await browsers.act(id, { kind: "credential", generation: 1, node: 3, account: "agent", field: "password" });
    await browsers.act(id, { kind: "press", key: "Tab" });
    await browsers.act(id, { kind: "goto", url: "/second" });
    await browsers.act(id, { kind: "back" });
    const kept = await browsers.stopRecording(id);
    assert.deepEqual(
      kept.steps.map(({ number, kind, code }) => [number, kind, code]),
      [
        [1, "open", 'await page.goto("/");'],
        [2, "click", `await ${ASK}.click();`],
        [3, "click", "// no locator tells the element apart: give it a label, a role and name, or a test id."],
        [4, "fill", "// A password was typed: the recording keeps none, a test reads it from a variable."],
        [5, "type", 'await page.keyboard.type("?");'],
        [6, "fill", `await ${CITY}.fill(process.env.SHOP_PASSWORD!);`],
        [7, "press", 'await page.keyboard.press("Tab");'],
        [8, "goto", 'await page.goto("/second");'],
        [9, "back", "await page.goBack();"],
      ],
    );
    assert.deepEqual(told.filter((event) => event.kind === "step").length, 11);
    assert.deepEqual(recordings.kept, [kept]);
    assert.equal(readFileSync(join(root, ".state", "recordings", "id-2.zip"), "utf8"), "zip");
    assert.equal(browsers.list()[0]?.recording, undefined);
    await assert.rejects(browsers.stopRecording(id), /records nothing/);
    assert.deepEqual(await browsers.recordings(), [
      { id: "id-2", application: "shop", environment: "local", startedAt: kept.startedAt, stoppedAt: kept.stoppedAt, stepCount: 9 },
    ]);
    assert.deepEqual(await browsers.recording("id-2"), kept);
    assert.equal(new TextDecoder().decode(await browsers.trace("id-2")), "zip");
    await assert.rejects(browsers.recording("nope"), UnknownRecordingError);
    await assert.rejects(browsers.trace("nope"), UnknownRecordingError);
    rmSync(join(root, ".state", "recordings", "id-2.zip"));
    await assert.rejects(browsers.trace("id-2"), UnknownRecordingError);
  });

  it("mark the value of a step kept, a secret read from its variable, and refuse a step the mark does not suit", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    await browsers.startRecording(id);
    await browsers.act(id, { kind: "type", text: "?" });
    const { id: recording } = await browsers.stopRecording(id);
    const marked = await browsers.markStep(recording, 2, { kind: "secret", variable: "SHOP_QUERY" });
    assert.deepEqual(
      [marked.steps[1]?.code, marked.steps[1]?.value, marked.steps[1]?.mark],
      ["await page.keyboard.type(process.env.SHOP_QUERY!);", undefined, { kind: "secret", variable: "SHOP_QUERY" }],
    );
    assert.deepEqual(await browsers.recording(recording), marked);
    await assert.rejects(browsers.markStep(recording, 1, { kind: "varied" }), BrowsingRefusedError);
    await assert.rejects(browsers.markStep("nope", 1), UnknownRecordingError);
  });

  it("replay a recording on a browser of its application, step by step, until one cannot be done, and say why", async () => {
    const browsers = browsersOf({ SHOP_PASSWORD: "p@ss" });
    const { id } = await browsers.open("shop", "local");
    const { id: other } = await browsers.open("desk", "local");
    const told: BrowsingEvent[] = [];
    await browsers.follow(id, (event) => told.push(event));
    const step = (number: number, rest: Partial<RecordedStep>): RecordedStep => ({
      number,
      kind: "click",
      at: "",
      page: { url: UI, title: "Shop" },
      code: "",
      ...rest,
    });
    const kept = (steps: RecordedStep[], id = `rec-${steps.length}`) =>
      recordings.add({ id, application: "shop", environment: "api-only", startedAt: "", stoppedAt: "", steps });
    await kept([
      step(1, { kind: "open", value: "/" }),
      step(2, { kind: "fill", locator: CITY, value: "Lyon" }),
      step(3, { kind: "fill", locator: CITY, code: `await ${CITY}.fill(process.env.SHOP_PASSWORD!);` }),
    ]);
    assert.deepEqual(await browsers.replay(id, "rec-3"), { browser: browsers.list()[0], replayed: 3, of: 3 });
    assert.deepEqual(asked.slice(-4), ["replay goto", "replay fill Lyon", "replay fill p@ss", "tabs closed"]);
    assert.equal(told.filter((event) => event.kind === "moved").length, 3);
    // A step on the tab of another application is done on its user interface in the environment of the browser, which the person following it is not shown.
    await kept([
      step(1, { kind: "open", value: "/" }),
      step(2, { kind: "open", value: "/desk", application: "desk" }),
      step(3, { kind: "click", locator: 'deskPage.getByRole("button", { name: "Take" })', application: "desk" }),
      step(4, { kind: "click", locator: 'backOfficePage.getByRole("button", { name: "Sign" })', application: "back-office" }),
      step(5, {}),
    ]);
    assert.deepEqual((await browsers.replay(id, "rec-5")).failure, {
      step: 4,
      reason: "Step 4 is done on the tab of back-office, which has no address of its user interface in local: give it one in the configuration, then replay.",
    });
    assert.deepEqual(asked.slice(-4), ["replay goto", "replay goto on http://localhost:3001/", "replay click on http://localhost:3001/", "tabs closed"]);
    assert.equal(told.filter((event) => event.kind === "moved").length, 4);
    await kept([step(1, { kind: "open", value: "/", application: "nowhere" })], "rec-nowhere");
    assert.match((await browsers.replay(id, "rec-nowhere")).failure!.reason, /Step 1 is done on the tab of nowhere, which has no address/);
    await kept([
      step(1, { kind: "open", value: "/" }),
      step(2, { kind: "fill", locator: CITY, mark: { kind: "secret", variable: "SHOP_CITY" } }),
      step(3, {}),
      step(4, {}),
    ]);
    assert.deepEqual(await browsers.replay(id, "rec-4"), {
      browser: browsers.list()[0],
      replayed: 1,
      of: 4,
      failure: { step: 2, reason: "The variable SHOP_CITY is not set: give it its value in the settings, then replay." },
    });
    await kept([step(1, {}), step(2, { locator: 'page.getByRole("button", { name: "Gone" })' })]);
    assert.deepEqual((await browsers.replay(id, "rec-2")).failure, {
      step: 1,
      reason: "Step 1 acts on an element no locator tells apart: cut it out of the recording, or record it again.",
    });
    await kept([step(1, { kind: "press", value: "Enter" })]);
    await assert.rejects(browsers.replay(id, "rec-1"), /crashed/);
    await assert.rejects(browsers.replay(other, "rec-3"), /The recording is of shop, and this browser shows desk: open a browser on shop to replay it\./);
    await assert.rejects(browsers.replay(id, "nope"), UnknownRecordingError);
    await assert.rejects(browsers.replay("nope", "rec-3"), UnknownBrowserError);
  });

  it("cut a step out of a recording kept, the next ones moving up a number, and refuse its only step", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    await browsers.startRecording(id);
    await browsers.act(id, { kind: "type", text: "?" });
    await browsers.act(id, { kind: "press", key: "Enter" });
    const { id: recording } = await browsers.stopRecording(id);
    const cut = await browsers.cutStep(recording, 2);
    assert.deepEqual(
      cut.steps.map(({ number, kind }) => [number, kind]),
      [
        [1, "open"],
        [2, "press"],
      ],
    );
    assert.deepEqual(await browsers.recording(recording), cut);
    const alone = await browsers.cutStep(recording, 1);
    await assert.rejects(browsers.cutStep(recording, 1), /A recording keeps at least one step/);
    assert.equal(alone.steps.length, 1);
    await assert.rejects(browsers.cutStep("nope", 1), UnknownRecordingError);
  });

  it("keep what a person expects an element to show as a step of the recording, and refuse it with no recording to keep it", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    await assert.rejects(browsers.act(id, { kind: "expect", generation: 1, node: 1 }), /Nothing is recorded: start a recording/);
    await browsers.startRecording(id);
    await browsers.act(id, { kind: "expect", generation: 1, node: 1 });
    await browsers.act(id, { kind: "expect", generation: 1, node: 2 });
    const kept = await browsers.stopRecording(id);
    assert.deepEqual(
      kept.steps.slice(1).map(({ kind, value, code }) => [kind, value, code]),
      [
        ["expect", "Ask", `await expect(${ASK}).toHaveText("Ask");`],
        ["expect", undefined, "// no locator tells the element apart: give it a label, a role and name, or a test id."],
      ],
    );
    assert.deepEqual(
      asked.filter((what) => what.startsWith("expect")),
      ["expect 1/1", "expect 1/2"],
    );
  });

  it("keep the recording of a browser closed, and close every browser as the instance stops", async () => {
    const browsers = browsersOf();
    const { id } = await browsers.open("shop", "local");
    await browsers.startRecording(id);
    await browsers.open("desk", "local");
    await browsers.closeAll();
    assert.deepEqual(
      recordings.kept.map((recording) => recording.id),
      ["id-2"],
    );
    assert.ok(existsSync(join(root, ".state", "recordings", "id-2.zip")));
    assert.deepEqual(browsers.list(), []);
    assert.equal(pages.closed, true);
    assert.equal(asked.filter((what) => what === "close").length, 2);
  });

  it("record nothing without a test repository, nor a trace kept under the default folder of state otherwise", async () => {
    const browsers = browsersOf(undefined, false);
    const { id } = await browsers.open("shop", "local");
    await assert.rejects(browsers.startRecording(id), /started without a test repository/);
    await configuration.record({ origin: "file", fileDigest: "a2", document: { ...DOCUMENT, repository: {} } }, 1);
    const kept = browsersOf();
    const other = await kept.open("shop", "local");
    await kept.startRecording(other.id);
    await kept.stopRecording(other.id);
    assert.ok(existsSync(join(root, ".oqas", "recordings", "id-3.zip")));
  });
});

describe("a run of a test kept as a recording", () => {
  /** An action of the run, done at a second of its own on the page of the address given. */
  const done = (method: string, url: string, second: number, more: Partial<TracedAction> = {}): TracedAction => ({
    method,
    params: {},
    at: `2026-12-05T02:00:0${second}.000Z`,
    page: "page@1",
    url,
    ...more,
  });
  const SAVE = { kind: "role", body: "button", options: { name: "Save", exact: true } };

  it("keeps what the run did on its first page, of the application and the environment that page shows, with its trace", async () => {
    const browsers = browsersOf(undefined, true, [
      done("goto", `${UI}orders`, 1),
      done("click", `${UI}orders`, 2, { locator: SAVE }),
      done("screenshot", UI, 3),
    ]);
    const recording = await browsers.recordRun(Uint8Array.of(7));
    assert.deepEqual(recording, {
      id: "id-1",
      application: "shop",
      environment: "local",
      startedAt: "2026-12-05T02:00:01.000Z",
      stoppedAt: "2026-12-05T02:00:02.000Z",
      steps: [
        {
          number: 1,
          kind: "open",
          at: "2026-12-05T02:00:01.000Z",
          page: { url: `${UI}orders`, title: "" },
          value: "/orders",
          code: 'await page.goto("/orders");',
        },
        {
          number: 2,
          kind: "click",
          at: "2026-12-05T02:00:02.000Z",
          page: { url: `${UI}orders`, title: "" },
          locator: 'page.getByRole("button", { name: "Save", exact: true })',
          code: 'await page.getByRole("button", { name: "Save", exact: true }).click();',
        },
      ],
    });
    assert.deepEqual(recordings.kept, [recording]);
    assert.deepEqual([...(await browsers.trace("id-1"))], [7]);
    // A credential of a test account the run typed is typed from its variable; one not set is no credential.
    const EMAIL = { kind: "label", body: "Email", options: {} };
    const signedIn = await browsersOf({ SHOP_USER: "max", SHOP_PASSWORD: "" }, true, [
      done("goto", UI, 1),
      done("fill", UI, 2, { locator: EMAIL, params: { value: "max" } }),
      done("fill", UI, 3, { locator: EMAIL, params: { value: "" } }),
    ]).recordRun(Uint8Array.of(9));
    assert.deepEqual(
      signedIn.steps.map(({ code }) => code),
      [
        'await page.goto("/");',
        'await page.getByLabel("Email", { exact: true }).fill(process.env.SHOP_USER!);',
        'await page.getByLabel("Email", { exact: true }).fill("");',
      ],
    );
    // What the run did on a page of another application is kept on its tab; on another page of the same, or of none, it is left out.
    const crossing = await browsersOf(undefined, true, [
      done("goto", `${UI}orders`, 1),
      done("goto", "http://localhost:3001/desk", 2, { page: "page@2" }),
      done("goto", `${UI}orders`, 3, { page: "page@3" }),
      done("goto", "http://localhost:9999/", 4, { page: "page@4" }),
    ]).recordRun(Uint8Array.of(10));
    assert.deepEqual(
      crossing.steps.map(({ application, code }) => [application, code]),
      [
        [undefined, 'await page.goto("/orders");'],
        ["desk", 'await deskPage.goto(new URL("/desk", process.env.OQAS_BASE_URL_DESK).href);'],
      ],
    );
    assert.equal(crossing.application, "shop");
    // The page of another application is kept of that application.
    const desk = await browsersOf(undefined, true, [done("goto", "http://localhost:3001/desk", 1)]).recordRun(Uint8Array.of(8));
    assert.deepEqual([desk.application, desk.environment], ["desk", "local"]);
  });

  it("is refused, saying what to do, and keeps nothing, when no recording can be made of the run", async () => {
    await assert.rejects(
      browsersOf(undefined, false).recordRun(Uint8Array.of(1)),
      /started without a test repository, which keeps the traces of the recordings/,
    );
    // The trace is read by the bundle of Playwright, which reads no archive in what is none.
    await assert.rejects(
      browsersOf().recordRun(Uint8Array.of(1)),
      (error) => error instanceof BrowsingRefusedError && /cannot be read: run the test again/.test(error.message),
    );
    await assert.rejects(
      browsersOf(undefined, true, [done("goto", "http://localhost:4000/", 1)]).recordRun(Uint8Array.of(1)),
      /No application of the configuration in force shows http:\/\/localhost:4000/,
    );
    await assert.rejects(browsersOf(undefined, true, [done("goto", "no address", 1)]).recordRun(Uint8Array.of(1)), /shows the page of the run/);
    await assert.rejects(browsersOf(undefined, true, []).recordRun(Uint8Array.of(1)), /shows the page of the run/);
    await assert.rejects(
      browsersOf(undefined, true, [done("screenshot", UI, 1)]).recordRun(Uint8Array.of(1)),
      /did nothing on its page that a recording keeps/,
    );
    await assert.rejects(
      new SharedBrowsers({
        repository: root,
        configuration: { inForce: async () => undefined, revisions: async () => [] },
        recordings,
        env: { current: async () => ({}) },
        readTrace: async () => [done("goto", UI, 1)],
      }).recordRun(Uint8Array.of(1)),
      /No application of the configuration in force shows http:\/\/localhost:3000/,
    );
    assert.deepEqual(recordings.kept, []);
    assert.deepEqual(readdirSync(join(root, ".state", "recordings")), []);
  });
});
