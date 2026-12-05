import assert from "node:assert/strict";
import { createWriteStream, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, describe, it } from "vitest";
import { tracedSteps } from "@open-qa-stack/domain";
import { testSite, type TestSite } from "@open-qa-stack/testing";
import { traceActions } from "../src/index.ts";

/** The zip writer of the bundle of Playwright, which writes the archives of its traces. */
const { yazl } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
  yazl: {
    ZipFile: new () => {
      addBuffer(buffer: Buffer, name: string): void;
      end(): void;
      outputStream: NodeJS.ReadableStream;
    };
  };
};

const site: TestSite = await testSite({
  "/": `<label for="city">City</label><input id="city">
<button onclick="out.textContent = 'Asked'">Ask</button><p id="out"></p>`,
  "/done": "<title>Done</title><h1>Asked</h1>",
});
const workspace = mkdtempSync(join(tmpdir(), "oqas-trace-actions-"));
let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
  await site.close();
  rmSync(workspace, { recursive: true, force: true });
});

/** Writes an archive of the files given, as a trace of a test is written. */
async function archive(name: string, files: Readonly<Record<string, string>>): Promise<string> {
  const file = join(workspace, name);
  const zip = new yazl.ZipFile();
  for (const [entry, text] of Object.entries(files)) zip.addBuffer(Buffer.from(text), entry);
  zip.end();
  await new Promise<void>((resolve, reject) =>
    zip.outputStream
      .pipe(createWriteStream(file))
      .on("close", () => resolve())
      .on("error", reject),
  );
  return file;
}

/** The lines of a file of a trace. */
const jsonl = (...lines: readonly unknown[]) => lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n");

/** A snapshot of a frame for an action, at a phase. */
const snapshot = (callId: string, phase: string, frameUrl: string, more: Record<string, unknown> = {}) => ({
  type: "frame-snapshot",
  snapshot: { callId, phase, pageId: "page@1", frameUrl, isMainFrame: true, ...more },
});

describe("the actions a run did, as its trace keeps them", () => {
  it("are read from the trace a browser kept: where the page went, what was clicked and given", async () => {
    const context = await browser.newContext();
    await context.tracing.start({ snapshots: true });
    const page = await context.newPage();
    await page.goto(`${site.origin}/`);
    await page.getByLabel("City").fill("Lyon");
    await page.getByRole("button", { name: "Ask" }).click();
    await page.goto(`${site.origin}/done`);
    const file = join(workspace, "library.zip");
    await context.tracing.stop({ path: file });
    await context.close();
    const actions = await traceActions(file);
    assert.deepEqual(
      actions.map(({ method, url }) => `${method} ${new URL(url).pathname}`),
      ["goto /", "fill /", "click /", "goto /done"],
    );
    assert.ok(actions.every((action) => !Number.isNaN(Date.parse(action.at)) && action.page === actions[0]!.page));
    assert.deepEqual(
      tracedSteps(actions, () => ({ uiUrl: `${site.origin}/`, credentials: new Map() })).map((step) => step.code),
      [
        'await page.goto("/");',
        'await page.getByLabel("City", { exact: true }).fill("Lyon");',
        'await page.getByRole("button", { name: "Ask" }).click();',
        'await page.goto("/done");',
      ],
    );
  });

  it("are put in order across the contexts of the browser, each told where its page was once done", async () => {
    const file = await archive("test.zip", {
      "test.trace": jsonl({ type: "before", callId: "t@1", startTime: 1, method: "test.step", params: {} }),
      "0-trace.trace": jsonl(
        { type: "context-options", wallTime: Date.parse("2026-12-05T01:00:00.000Z"), monotonicTime: 100 },
        { type: "before", callId: "c@1", startTime: 100, method: "goto", params: { url: "/" } },
        snapshot("c@1", "before", "about:blank"),
        snapshot("c@1", "after", "http://localhost:3000/"),
        { type: "before", callId: "c@3", startTime: 300, method: "click", params: { selector: 'internal:role=button[name="Save"s]' } },
        snapshot("c@3", "after", "http://localhost:3000/saved"),
        snapshot("c@3", "before", "http://localhost:3000/"),
        snapshot("c@3", "action", "http://localhost:3000/frame", { isMainFrame: false }),
        "no json",
        { type: "before", callId: "c@9", startTime: 900, method: "newPage" },
      ),
      "1-trace.trace": jsonl(
        { type: "before", callId: "d@2", startTime: 200, method: "reload" },
        snapshot("d@2", "after", "http://localhost:3001/", { pageId: "page@2" }),
        { type: "before", callId: "d@4", startTime: 400, method: "click", params: { selector: "internal:role=" } },
        snapshot("d@4", "after", "http://localhost:3001/", { pageId: "page@2" }),
      ),
    });
    assert.deepEqual(await traceActions(file), [
      { method: "goto", params: { url: "/" }, at: "2026-12-05T01:00:00.000Z", page: "page@1", url: "http://localhost:3000/" },
      // A context that tells no clock tells its times as they are.
      { method: "reload", params: {}, at: new Date(200).toISOString(), page: "page@2", url: "http://localhost:3001/" },
      {
        method: "click",
        params: { selector: 'internal:role=button[name="Save"s]' },
        at: "2026-12-05T01:00:00.200Z",
        page: "page@1",
        url: "http://localhost:3000/saved",
        locator: { kind: "role", body: "button", options: { attrs: [], exact: true, name: "Save" } },
      },
      // A selector Playwright reads as no locator gives none.
      { method: "click", params: { selector: "internal:role=" }, at: new Date(400).toISOString(), page: "page@2", url: "http://localhost:3001/" },
    ]);
  });

  it("keep the pattern a text is found by, as its source and its flags", async () => {
    const selector = "internal:role=row >> internal:has-text=/ly\\/on/i";
    const file = await archive("pattern.zip", {
      "trace.trace": jsonl(
        { type: "before", callId: "c@1", startTime: 100, method: "click", params: { selector } },
        snapshot("c@1", "after", "http://localhost:3000/"),
      ),
    });
    const [action] = await traceActions(file);
    assert.deepEqual(action?.locator, {
      kind: "role",
      body: "row",
      options: { attrs: [] },
      next: { kind: "has-text", body: { pattern: "ly\\/on", flags: "i" }, options: {} },
    });
    // Patterns are written so only while the trace is read.
    assert.equal(JSON.stringify(/x/), "{}");
  });

  it("are refused for a file that is no archive", async () => {
    const file = join(workspace, "not.zip");
    writeFileSync(file, "zip");
    await assert.rejects(traceActions(file));
  });
});
