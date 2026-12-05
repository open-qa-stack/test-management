import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import { UnknownCaptureError, UnknownExecutionError, UnknownTraceError, type OqasConfig } from "@open-qa-stack/domain";
import { PastRuns, RepositoryBlocks, TestReadings } from "../src/index.ts";
import { MemoryBlockCatalogStore } from "./support/memory-block-catalog-store.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";

/** A configuration whose applications are in `apps`, and whose state is in `.oqas`. */
const DOCUMENT = {
  formatVersion: 1,
  applications: [{ id: "shop", name: "Shop", type: "api", authentication: { method: "none" }, environments: [{ name: "local" }] }],
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as OqasConfig;

/** The path of the test of the shop, from the root of the repository. */
const SEARCH = "apps/shop/tests/orders/search.spec.ts";

/** A report of the test of the shop, passed or failed, with the attachments given. */
function report(status: "passed" | "failed", attachments: readonly object[]): string {
  const steps = [
    { title: "1. Open the orders", duration: 20 },
    { title: "2. Search", duration: 30, ...(status === "failed" ? { error: { message: "Error: none" } } : {}) },
  ];
  return JSON.stringify({
    suites: [
      {
        title: "shop/tests/orders/search.spec.ts",
        file: "shop/tests/orders/search.spec.ts",
        specs: [
          {
            title: "Search an order",
            file: "shop/tests/orders/search.spec.ts",
            line: 3,
            tests: [
              {
                projectName: "shop",
                status: status === "passed" ? "expected" : "unexpected",
                expectedStatus: "passed",
                results: [{ status, steps, attachments }],
              },
            ],
          },
        ],
      },
    ],
  });
}

/** A test repository whose runs are those given, by the name of their folder. */
function repository(runs: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "oqas-test-readings-"));
  for (const [run, text] of Object.entries(runs)) {
    mkdirSync(join(root, ".oqas", "runs", run), { recursive: true });
    writeFileSync(join(root, ".oqas", "runs", run, "report.json"), text);
  }
  // The state of a run beside its folder is no run.
  mkdirSync(join(root, ".oqas", "runs"), { recursive: true });
  writeFileSync(join(root, ".oqas", "runs", "run-2026-11-19T09-00-00-000Z.json"), "{}");
  return root;
}

/** The operations on a repository, once the configuration is in force, its runs kept as executions as an instance keeps them when it starts. */
async function readings(root: string | undefined, executions = new MemoryExecutionStore()): Promise<TestReadings> {
  const configuration = new MemoryConfigurationStore();
  await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
  const blocks = new RepositoryBlocks({ repository: root, configuration, executions, catalogs: new MemoryBlockCatalogStore() });
  await new PastRuns(root, configuration, executions, blocks).take();
  return new TestReadings(root, configuration, executions);
}

/** The run of the shop, by the name of its folder. */
const RUN = "run-2026-11-19T08-00-00-000Z";

describe("a test of the repository read in steps", () => {
  it("is read from the latest execution that ran it, which it names, without reading its report again", async () => {
    const root = repository({
      [RUN]: report("failed", []),
      "run-2026-11-19T07-00-00-000Z": report("passed", []),
      // A later run that did not run the test, and one whose report is not one, do not count.
      "run-2026-11-19T09-00-00-000Z": JSON.stringify({ suites: [] }),
      "run-2026-11-19T10-00-00-000Z": "not a report",
    });
    const operations = await readings(root);
    // The report is gone once the execution is kept: the test is read all the same.
    writeFileSync(join(root, ".oqas", "runs", RUN, "report.json"), "gone");
    const read = await operations.read(SEARCH);
    assert.deepEqual([read.run, read.ranAt], [RUN, "2026-11-19T08:00:00.000Z"]);
    assert.equal((await operations.read(SEARCH)).execution, read.execution);
    assert.match(read.execution!, /^[\w-]+$/);
    assert.deepEqual(
      [read.path, read.view?.id, read.view?.failedStep, read.view?.steps.map((step) => step.title), read.traced],
      [SEARCH, "shop › shop/tests/orders/search.spec.ts:3 › Search an order", 2, ["1. Open the orders", "2. Search"], false],
    );
  });

  it("is read for a journey across applications, which the runner names from the folder of the applications", async () => {
    const journey = report("passed", []).replaceAll("shop/tests/orders/search.spec.ts", "../journeys/shop/orders/search.spec.ts");
    const read = await (await readings(repository({ [RUN]: journey }))).read("journeys/shop/orders/search.spec.ts");
    assert.deepEqual([read.run, read.view?.id], [RUN, "shop › ../journeys/shop/orders/search.spec.ts:3 › Search an order"]);
  });

  it("tells the steps of the blocks of the catalogue, and those that check a relay, as they were when the execution was kept", async () => {
    const steps = report("passed", []).replace(
      '{"title":"1. Open the orders","duration":20}',
      '{"title":"1. Open the orders","duration":20,"steps":[{"title":"Open the orders","duration":5},{"title":"Relay from desk to shop","duration":9}]}',
    );
    const root = repository({ [RUN]: steps });
    mkdirSync(join(root, "apps", "shop", "blocks"), { recursive: true });
    writeFileSync(
      join(root, "apps", "shop", "blocks", "orders.ts"),
      'import { test, type Page } from "@playwright/test";\n\nexport function openOrders(page: Page): Promise<void> {\n  return test.step("Open the orders", async () => {\n    await page.goto("/orders");\n  });\n}\n',
    );
    const read = await (await readings(root)).read(SEARCH);
    assert.deepEqual(
      read.view?.steps[0]?.steps.map((step) => step.role),
      [
        { kind: "block", application: "shop", name: "openOrders" },
        { kind: "relay", from: "desk", to: "shop" },
      ],
    );
    assert.equal(read.view?.steps[0]?.role, undefined);
  });

  it("has no view for a test no execution ran, nor for a path outside the folders of the tests, nor without a repository or a configuration", async () => {
    const root = repository({ [RUN]: report("passed", []) });
    const operations = await readings(root);
    assert.deepEqual(await operations.read("apps/shop/tests/other.spec.ts"), { path: "apps/shop/tests/other.spec.ts" });
    assert.deepEqual(await operations.read("shop/tests/orders/search.spec.ts"), { path: "shop/tests/orders/search.spec.ts" });
    assert.deepEqual(await (await readings(mkdtempSync(join(tmpdir(), "oqas-no-runs-")))).read(SEARCH), { path: SEARCH });
    assert.deepEqual(await (await readings(undefined)).read(SEARCH), { path: SEARCH });
    assert.deepEqual(await new TestReadings(root, new MemoryConfigurationStore(), new MemoryExecutionStore()).read(SEARCH), { path: SEARCH });
  });

  it("is read from an execution the instance keeps, at its date, even when a later one ran it", async () => {
    const root = repository({ [RUN]: report("failed", []), "run-2026-11-19T09-00-00-000Z": report("passed", []) });
    const executions = new MemoryExecutionStore();
    const operations = await readings(root, executions);
    const read = await operations.read(SEARCH, RUN);
    assert.deepEqual([read.run, read.ranAt, read.view?.failedStep], [RUN, "2026-11-19T08:00:00.000Z", 2]);
    // An execution kept without its tests in steps, or that did not run the test, has no view of it; one the instance does not keep is refused.
    await executions.add({ id: "e1", origin: "design", ranAt: "2026-11-19T11:00:00.000Z", report: ".oqas/runs/run-gone/report.json", results: [] });
    assert.deepEqual(await operations.read(SEARCH, "e1"), { path: SEARCH });
    assert.deepEqual(await operations.read("apps/shop/tests/other.spec.ts", RUN), { path: "apps/shop/tests/other.spec.ts" });
    await assert.rejects(operations.read(SEARCH, "e2"), new UnknownExecutionError("e2"));
  });
});

describe("the capture of a step of a test", () => {
  it("is the one attached under the number of the step: one the report held is written beside it once, one in a file of the repository stays there", async () => {
    const root = repository({});
    const file = join(root, ".oqas", "runs", "shot.png");
    writeFileSync(file, "png bytes");
    const run = join(root, ".oqas", "runs", RUN);
    mkdirSync(run, { recursive: true });
    writeFileSync(
      join(run, "report.json"),
      report("passed", [
        { name: "1", contentType: "image/png", body: Buffer.from("in the report").toString("base64") },
        { name: "2", path: file },
      ]),
    );
    const operations = await readings(root);
    assert.equal(readFileSync(join(run, "captures", "0", "1.png"), "utf8"), "in the report");
    const first = await operations.capture(SEARCH, 1);
    assert.deepEqual([first.contentType, Buffer.from(first.bytes).toString()], ["image/png", "in the report"]);
    const second = await operations.capture(SEARCH, 2);
    assert.deepEqual([second.contentType, Buffer.from(second.bytes).toString()], ["application/octet-stream", "png bytes"]);
    // A step the test does not have has no capture, nor has a test no execution ran.
    await assert.rejects(operations.capture(SEARCH, 3), new UnknownCaptureError(SEARCH, 3));
    await assert.rejects(operations.capture("apps/shop/tests/other.spec.ts", 1), UnknownCaptureError);
  });

  it("is never read outside the repository, and is none once its file is gone", async () => {
    const root = repository({});
    const run = join(root, ".oqas", "runs", RUN);
    mkdirSync(run, { recursive: true });
    writeFileSync(
      join(run, "report.json"),
      report("passed", [
        { name: "1", contentType: "image/png", path: "/etc/hosts" },
        { name: "2", contentType: "image/png", path: join(run, "gone.png") },
      ]),
    );
    const operations = await readings(root);
    for (const step of [1, 2]) await assert.rejects(operations.capture(SEARCH, step), new UnknownCaptureError(SEARCH, step));
  });

  it("is, at the step that failed with none of its own, the page the runner captured at the failure", async () => {
    const root = repository({});
    const shot = join(root, ".oqas", "runs", "test-failed-1.png");
    writeFileSync(shot, "failure bytes");
    const run = join(root, ".oqas", "runs", RUN);
    mkdirSync(run, { recursive: true });
    writeFileSync(join(run, "report.json"), report("failed", [{ name: "screenshot", contentType: "image/png", path: shot }]));
    const operations = await readings(root);
    const failed = await operations.capture(SEARCH, 2);
    assert.deepEqual([failed.contentType, Buffer.from(failed.bytes).toString()], ["image/png", "failure bytes"]);
    await assert.rejects(operations.capture(SEARCH, 1), new UnknownCaptureError(SEARCH, 1));
  });

  it("is read from an execution the instance keeps, when one is named", async () => {
    const root = repository({
      [RUN]: report("passed", [{ name: "1", contentType: "image/png", body: Buffer.from("then").toString("base64") }]),
      "run-2026-11-19T09-00-00-000Z": report("passed", [{ name: "1", contentType: "image/png", body: Buffer.from("later").toString("base64") }]),
    });
    const operations = await readings(root);
    assert.equal(Buffer.from((await operations.capture(SEARCH, 1)).bytes).toString(), "later");
    assert.equal(Buffer.from((await operations.capture(SEARCH, 1, RUN)).bytes).toString(), "then");
    await assert.rejects(operations.capture(SEARCH, 1, "e2"), new UnknownExecutionError("e2"));
  });
});

/** A report of the test of the shop whose attempts kept the attachments given, the first attempt first. */
function attempts(...attached: readonly (readonly object[])[]): string {
  const text = JSON.parse(report("failed", [])) as { suites: [{ specs: [{ tests: [{ results: object[] }] }] }] };
  text.suites[0].specs[0].tests[0].results = attached.map((attachments) => ({ status: "failed", attachments }));
  return JSON.stringify(text);
}

/** A repository whose one run kept the attempts given, with the files of the run given, by their names. */
function traced(files: readonly string[], ...attached: readonly (readonly object[])[]): { root: string; run: string } {
  const root = repository({});
  const run = join(root, ".oqas", "runs", RUN);
  mkdirSync(run, { recursive: true });
  for (const name of files) writeFileSync(join(run, name), name);
  writeFileSync(join(run, "report.json"), attempts(...attached.map((attachments) => attachments.map((attachment) => resolved(run, attachment)))));
  return { root, run };
}

/** An attachment whose path, when relative, is in the folder of the run. */
function resolved(run: string, attachment: object): object {
  const { path } = attachment as { path?: string };
  return path === undefined || path.startsWith("/") ? attachment : { ...attachment, path: join(run, path) };
}

describe("the trace of a test", () => {
  it("is the archive the latest attempt that kept one wrote in the repository, which the reading says it has", async () => {
    const trace = (name: string) => ({ name: "trace", contentType: "application/zip", path: name });
    // The second attempt kept a trace, the third none: the trace is that of the second.
    const { root } = traced(["first.zip", "retry.zip"], [trace("first.zip")], [trace("retry.zip"), { name: "trace", body: "aW4gdGhlIHJlcG9ydA==" }], []);
    const operations = await readings(root);
    assert.equal(Buffer.from(await operations.trace(SEARCH)).toString(), "retry.zip");
    assert.equal((await operations.read(SEARCH)).traced, true);
  });

  it("is none for a test without one, outside the repository, gone, or that no execution ran, and is read from an execution named", async () => {
    for (const attached of [[], [{ name: "trace", path: "/etc/hosts" }], [{ name: "trace", path: "gone.zip" }]]) {
      const operations = await readings(traced([], attached).root);
      await assert.rejects(operations.trace(SEARCH), new UnknownTraceError(SEARCH));
    }
    assert.equal((await (await readings(traced([], [{ name: "trace", path: "gone.zip" }]).root)).read(SEARCH)).traced, true);
    const outside = await readings(traced([], [{ name: "trace", path: "/etc/hosts" }]).root);
    assert.equal((await outside.read(SEARCH)).traced, false);
    await assert.rejects(outside.trace("apps/shop/tests/other.spec.ts"), new UnknownTraceError("apps/shop/tests/other.spec.ts"));
    const kept = await readings(traced(["then.zip"], [{ name: "trace", path: "then.zip" }]).root);
    assert.equal(Buffer.from(await kept.trace(SEARCH, RUN)).toString(), "then.zip");
    await assert.rejects(kept.trace(SEARCH, "e2"), new UnknownExecutionError("e2"));
  });
});
