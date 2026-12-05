import assert from "node:assert/strict";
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

    assert.equal((await terminal.oqas(["recordings"])).out, "rec-1  shop in local  2026-12-05T01:00:00.000Z to 2026-12-05T01:02:00.000Z  2 steps\n");
    const list = JSON.parse((await terminal.oqas(["recordings", "--output", "json"])).out) as RecordingSummary[];
    assert.deepEqual(
      list.map(({ id, stepCount }) => [id, stepCount]),
      [["rec-1", 2]],
    );
    assert.equal((await terminal.oqas(["recordings", "show", "rec-1"])).out, `${recordingLines(RECORDING).join("\n")}\n`);
    const traced = await terminal.oqas(["recordings", "trace", "rec-1", join(terminal.root, "out.zip")]);
    assert.equal(traced.out, `The trace of the recording rec-1 is written to ${join(terminal.root, "out.zip")}: npx playwright show-trace opens it.\n`);
    assert.equal(readFileSync(join(terminal.root, "out.zip"), "utf8"), "zip");
    assert.deepEqual(await terminal.oqas(["recordings", "show", "rec-9"]), { code: 3, out: "", err: "The instance keeps no recording under rec-9.\n" });
  });

  it("tells each step with the page it was on and its code, line by line", () => {
    assert.deepEqual(recordingLines({ ...RECORDING, steps: RECORDING.steps.slice(0, 1) }), [
      "rec-1  shop in local  2026-12-05T01:00:00.000Z to 2026-12-05T01:02:00.000Z  1 step",
      "  1. Quotes",
      '     await page.goto("/quotes");',
    ]);
    assert.deepEqual(recordingLines(RECORDING).slice(3), [
      "  2. http://localhost:5173/quotes",
      "     // no locator tells the element apart: give it a label, a role and name, or a test id.",
      "     await page.mouse.click(0, 0);",
    ]);
  });
});

describe("the arguments of oqas recordings", () => {
  it("take nothing, show then a recording, or trace then a recording and a file, and nothing of a session", () => {
    const usage = "oqas recordings takes nothing; show then a recording; or trace then a recording and a file.";
    for (const words of [["show"], ["trace", "rec-1"], ["play", "rec-1"]])
      assert.deepEqual(parseArguments(["recordings", ...words]), { ok: false, error: usage });
    assert.deepEqual(parseArguments(["recordings", "--brief", "x"]), {
      ok: false,
      error: "oqas recordings tells the navigations recorded in the console: it takes no --brief, --environment nor --follow.",
    });
  });
});
