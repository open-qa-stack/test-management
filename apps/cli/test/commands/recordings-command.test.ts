import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "vitest";
import type { Recording, RecordingSummary } from "@open-qa-stack/domain";
import { InstanceDatabase, instanceDatabaseUrl } from "@open-qa-stack/store";
import { parseArguments } from "../../src/arguments/parse-arguments.ts";
import { recordingLines } from "../../src/output/recording-lines.ts";
import { Terminal } from "../support/terminal.ts";

let terminal: Terminal;
afterEach(() => terminal.close());

const PAGE = { url: "http://localhost:5173/quotes", title: "Quotes" };

const RECORDING: Recording = {
  id: "rec-1",
  application: "shop",
  environment: "local",
  startedAt: "2026-12-05T01:00:00.000Z",
  stoppedAt: "2026-12-05T01:02:00.000Z",
  steps: [
    { number: 1, kind: "open", at: "2026-12-05T01:00:00.000Z", page: PAGE, code: 'await page.goto("/quotes");' },
    { number: 3, kind: "type", at: "2026-12-05T01:01:30.000Z", page: PAGE, value: "Lyon", code: 'await page.keyboard.type("Lyon");' },
    {
      number: 2,
      kind: "click",
      at: "2026-12-05T01:01:00.000Z",
      page: { url: PAGE.url, title: "" },
      code: "// no locator tells the element apart: give it a label, a role and name, or a test id.\nawait page.mouse.click(0, 0);",
    },
  ],
};

describe("oqas recordings", () => {
  it("lists the navigations recorded, tells one with its steps, and writes its trace, as lines or as JSON", async () => {
    terminal = await Terminal.open([]);
    assert.deepEqual(await terminal.oqas(["recordings"]), {
      code: 0,
      out: "No navigation was recorded yet: record one from the screen of the console.\n",
      err: "",
    });
    const instance = new InstanceDatabase(instanceDatabaseUrl(undefined, terminal.root), { log: () => undefined, warn: () => undefined });
    await instance.recordings.add(RECORDING);
    await instance.close();
    mkdirSync(join(terminal.root, ".oqas", "recordings"), { recursive: true });
    writeFileSync(join(terminal.root, ".oqas", "recordings", "rec-1.zip"), "zip");

    assert.equal((await terminal.oqas(["recordings"])).out, "rec-1  shop in local  2026-12-05T01:00:00.000Z to 2026-12-05T01:02:00.000Z  3 steps\n");
    const list = JSON.parse((await terminal.oqas(["recordings", "--output", "json"])).out) as RecordingSummary[];
    assert.deepEqual(
      list.map(({ id, stepCount }) => [id, stepCount]),
      [["rec-1", 3]],
    );
    assert.equal((await terminal.oqas(["recordings", "show", "rec-1"])).out, `${recordingLines(RECORDING).join("\n")}\n`);
    const traced = await terminal.oqas(["recordings", "trace", "rec-1", join(terminal.root, "out.zip")]);
    assert.equal(traced.out, `The trace of the recording rec-1 is written to ${join(terminal.root, "out.zip")}: npx playwright show-trace opens it.\n`);
    assert.equal(readFileSync(join(terminal.root, "out.zip"), "utf8"), "zip");
    assert.deepEqual(await terminal.oqas(["recordings", "show", "rec-9"]), { code: 3, out: "", err: "The instance keeps no recording under rec-9.\n" });
  });

  it("marks the value of a step, a secret or data to vary, takes a mark to vary away, and refuses a step it does not suit", async () => {
    terminal = await Terminal.open([]);
    await terminal.oqas(["recordings"]);
    const instance = new InstanceDatabase(instanceDatabaseUrl(undefined, terminal.root), { log: () => undefined, warn: () => undefined });
    await instance.recordings.add(RECORDING);
    await instance.close();
    const varied = await terminal.oqas(["recordings", "mark", "rec-1", "3", "varied"]);
    assert.deepEqual(varied.out.split("\n").slice(1, 4), ["  1. Quotes", '     await page.goto("/quotes");', "  3. Quotes  [varied]"]);
    const unmarked = JSON.parse((await terminal.oqas(["recordings", "mark", "rec-1", "3", "none", "--output", "json"])).out) as Recording;
    assert.equal(unmarked.steps[1]?.mark, undefined);
    const secret = await terminal.oqas(["recordings", "mark", "rec-1", "3", "secret", "SHOP_CITY"]);
    assert.deepEqual(secret.out.split("\n").slice(3, 5), ["  3. Quotes  [secret SHOP_CITY]", "     await page.keyboard.type(process.env.SHOP_CITY!);"]);
    const refused = await terminal.oqas(["recordings", "mark", "rec-1", "1", "varied"]);
    assert.deepEqual([refused.code === 0, refused.err.includes("Step 1 gives no value to mark")], [false, true]);
    const cut = await terminal.oqas(["recordings", "cut", "rec-1", "2"]);
    assert.deepEqual(cut.out.split("\n").slice(1, 4), ["  1. Quotes", '     await page.goto("/quotes");', "  2. Quotes  [secret SHOP_CITY]"]);
  });

  it("makes a block of a recording in the test repository, and commits it", async () => {
    terminal = await Terminal.open([]);
    await terminal.oqas(["recordings"]);
    const instance = new InstanceDatabase(instanceDatabaseUrl(undefined, terminal.root), { log: () => undefined, warn: () => undefined });
    await instance.recordings.add(RECORDING);
    await instance.close();
    const made = await terminal.oqas(["recordings", "block", "rec-1", "Ask", "a", "quote"]);
    assert.equal(
      execFileSync("git", ["log", "-1", "--format=%s"], { cwd: terminal.root, encoding: "utf8" }),
      'test: add the block "Ask a quote" from a recording\n',
    );
    assert.match(made.out, /^The block askAQuote, "Ask a quote", is written to \S+\/blocks\/ask-a-quote\.ts and committed: \(page: Page\) => Promise<void>\n$/);
  });

  it("tells each step with the page it was on and its code, line by line", () => {
    assert.deepEqual(recordingLines({ ...RECORDING, steps: RECORDING.steps.slice(0, 1) }), [
      "rec-1  shop in local  2026-12-05T01:00:00.000Z to 2026-12-05T01:02:00.000Z  1 step",
      "  1. Quotes",
      '     await page.goto("/quotes");',
    ]);
    assert.deepEqual(recordingLines(RECORDING).slice(5), [
      "  2. http://localhost:5173/quotes",
      "     // no locator tells the element apart: give it a label, a role and name, or a test id.",
      "     await page.mouse.click(0, 0);",
    ]);
  });
});

describe("the arguments of oqas recordings", () => {
  it("take nothing, show then a recording, trace then a recording and a file, mark then a step and its mark, cut then a step, block then a title, and nothing of a session", () => {
    const usage =
      "oqas recordings takes nothing; show then a recording; trace then a recording and a file; mark then a recording, the number of a step and secret <VARIABLE>, varied or none; cut then a recording and the number of a step; block then a recording and the title of the block; or record then a test and an execution, the latest by default.";
    assert.deepEqual(parseArguments(["recordings", "mark", "rec-1", "3", "none"]), {
      ok: true,
      arguments: { command: { name: "recordings", action: "mark", id: "rec-1", number: 3 }, follow: false, output: "text" },
    });
    assert.deepEqual(parseArguments(["recordings", "cut", "rec-1", "3"]), {
      ok: true,
      arguments: { command: { name: "recordings", action: "cut", id: "rec-1", number: 3 }, follow: false, output: "text" },
    });
    assert.deepEqual(parseArguments(["recordings", "block", "rec-1", "Ask", "a", "quote"]), {
      ok: true,
      arguments: { command: { name: "recordings", action: "block", id: "rec-1", title: "Ask a quote" }, follow: false, output: "text" },
    });
    assert.deepEqual(parseArguments(["recordings", "record", "apps/a.spec.ts"]), {
      ok: true,
      arguments: { command: { name: "recordings", action: "record", path: "apps/a.spec.ts" }, follow: false, output: "text" },
    });
    assert.deepEqual(parseArguments(["recordings", "record", "apps/a.spec.ts", "e1"]), {
      ok: true,
      arguments: { command: { name: "recordings", action: "record", path: "apps/a.spec.ts", execution: "e1" }, follow: false, output: "text" },
    });
    for (const words of [
      ["record"],
      ["record", "apps/a.spec.ts", "e1", "e2"],
      ["show"],
      ["block", "rec-1"],
      ["trace", "rec-1"],
      ["play", "rec-1"],
      ["mark", "rec-1", "0", "varied"],
      ["mark", "rec-1", "3", "secret", "city"],
      ["mark", "rec-1", "3", "none", "x"],
      ["mark", "rec-1", "3", "varied", "x"],
      ["mark", "rec-1", "3"],
      ["mark"],
      ["cut", "rec-1"],
      ["cut", "rec-1", "0"],
      ["cut", "rec-1", "2", "x"],
    ])
      assert.deepEqual(parseArguments(["recordings", ...words]), { ok: false, error: usage });
    assert.deepEqual(parseArguments(["recordings", "--brief", "x"]), {
      ok: false,
      error: "oqas recordings tells the navigations recorded in the console: it takes no --brief, --environment nor --follow.",
    });
  });
});
