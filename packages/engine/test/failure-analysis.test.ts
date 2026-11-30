import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "vitest";
import { resolvedConfig, type Execution, type OqasConfig } from "@open-qa-stack/domain";
import { answer, scriptedServer, toolCalls, type ScriptedServer } from "@open-qa-stack/testing";
import { MODEL, configText } from "@open-qa-stack/testing/test-repository";
import { analyseFailures } from "../src/executions/failure-analysis.ts";
import { liveRuntime } from "../src/index.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";

/** A file of tests no repository holds: its text cannot be read. */
const SEARCH = "apps/shop/tests/search.spec.ts";

/** An execution of the test of the search, kept at a minute after noon, with what came of it. */
const run = (id: string, minute: number, verdict: Execution["results"][number]["verdict"], title = "Search"): Execution => ({
  id,
  origin: "manual",
  ranAt: `2026-11-29T12:0${minute}:00.000Z`,
  environment: "local",
  report: `.oqas/runs/${id}/report.json`,
  results: [{ path: SEARCH, title, project: "shop", verdict, durationMs: 10 }],
});

let server: ScriptedServer | undefined;
let root: string;
afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(root, { recursive: true, force: true });
});

describe("the analysis of the failed tests of an execution", () => {
  it("gives the analyst what came of each test in the runs before, the skipped and the other tests aside, and says when its file cannot be read", async () => {
    root = mkdtempSync(join(tmpdir(), "oqas-analysis-"));
    const store = new MemoryExecutionStore();
    for (const [id, minute, verdict] of [
      ["e1", 1, "passed"],
      ["e2", 2, "skipped"],
      ["e3", 3, "flaky"],
    ] as const)
      await store.add(run(id, minute, verdict));
    await store.add(run("other", 4, "failed", "Filter"));
    await store.add(run("e5", 5, "failed"));
    server = await scriptedServer(Array.from({ length: 4 }, () => ({ body: answer(MODEL, "Done.") })));
    // What the team asks of the analyst is given to it.
    const agents = { "failure-analyst": { instructions: "Name the screen of each failure." } };
    const config = resolvedConfig(JSON.parse(configText(server.baseUrl, { agents })) as OqasConfig);
    // The runtime closes with an error: the readings are kept before, and the error is thrown.
    const openRuntime = async () => {
      const open = await liveRuntime(config, {});
      return { runtime: open.runtime, close: () => open.close().then(() => Promise.reject(new Error("the gateway hangs"))) };
    };
    await assert.rejects(analyseFailures({ repository: root, store, openRuntime }, config, (await store.get("e5"))!), /the gateway hangs/);
    const request = JSON.stringify(server.requests[0]!.body);
    assert.ok(request.includes("History, latest first: flaky, passed"), request);
    assert.ok(request.includes("Its file could not be read."));
    assert.ok(request.includes("Name the screen of each failure."));
    assert.ok(request.includes("Failure: the report says nothing of where or why."));
    assert.deepEqual((await store.get("e5"))!.results[0]!.reading, { unavailable: "The analyst gave no reading of this test." });
  });

  it("reads nothing of an execution without a failed test, and tells why a runtime that cannot be opened read nothing", async () => {
    root = mkdtempSync(join(tmpdir(), "oqas-analysis-"));
    const store = new MemoryExecutionStore();
    const config = resolvedConfig(JSON.parse(configText("http://127.0.0.1:9/v1")) as OqasConfig);
    const opened: string[] = [];
    const openRuntime = () => {
      opened.push("opened");
      // oxlint-disable-next-line prefer-promise-reject-errors -- a runtime may refuse with what is no error.
      return Promise.reject("the model is down");
    };
    await store.add(run("e1", 1, "passed"));
    await analyseFailures({ repository: root, store, openRuntime }, config, (await store.get("e1"))!);
    assert.deepEqual(opened, []);
    await store.add(run("e2", 2, "failed"));
    await analyseFailures({ repository: root, store, openRuntime }, config, (await store.get("e2"))!);
    assert.deepEqual((await store.get("e2"))!.results[0]!.reading, { unavailable: "The model could not be reached: the model is down" });
  });

  it("shows a model that reads images the screenshot of a failure the run left, and tells none it cleared", async () => {
    root = mkdtempSync(join(tmpdir(), "oqas-analysis-"));
    const store = new MemoryExecutionStore();
    const kept = join(root, "search-failed.png");
    // A PNG image of one pixel.
    writeFileSync(kept, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const spec = (title: string, line: number, screenshot: string) => ({
      title,
      file: "shop/tests/search.spec.ts",
      line,
      tests: [
        {
          projectName: "shop",
          status: "unexpected",
          expectedStatus: "passed",
          results: [{ status: "failed", attachments: [{ name: "screenshot", contentType: "image/png", path: screenshot }] }],
        },
      ],
    });
    mkdirSync(join(root, ".oqas/runs/e1"), { recursive: true });
    writeFileSync(
      join(root, ".oqas/runs/e1/report.json"),
      JSON.stringify({
        suites: [
          {
            title: "shop/tests/search.spec.ts",
            file: "shop/tests/search.spec.ts",
            specs: [spec("Search", 3, kept), spec("Filter", 9, join(root, "cleared.png"))],
          },
        ],
      }),
    );
    await store.add({ ...run("e1", 1, "failed"), results: [...run("e1", 1, "failed").results, ...run("e1", 1, "failed", "Filter").results] });
    server = await scriptedServer([
      { body: toolCalls(MODEL, [{ id: "c1", name: "view_screenshot", arguments: { path: kept } }]) },
      ...Array.from({ length: 4 }, () => ({ body: answer(MODEL, "Done.") })),
    ]);
    const document = JSON.parse(configText(server.baseUrl)) as OqasConfig;
    const config = resolvedConfig({ ...document, model: { ...document.model, capabilities: ["vision"] } } as OqasConfig);
    const openRuntime = () => liveRuntime(config, {});
    await analyseFailures({ repository: root, store, openRuntime }, config, (await store.get("e1"))!);
    const request = JSON.stringify(server.requests[0]!.body);
    assert.ok(request.includes(`Screenshot at the failure: ${kept}`), request);
    assert.ok(!request.includes("cleared.png"));
    assert.ok(request.includes('"name":"view_screenshot"'));
    // The image it asked for reaches the model.
    assert.ok(JSON.stringify(server.requests[1]!.body).includes("data:image/png;base64,iVBORw0KGgo"));
  });
});
