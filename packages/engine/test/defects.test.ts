import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  DefectRefusedError,
  StaleVersionError,
  UnknownDefectError,
  type Campaign,
  type Execution,
  type ExecutionVerdict,
  type TestExecution,
} from "@open-qa-stack/domain";
import { Defects } from "../src/index.ts";
import { MemoryCampaignStore } from "./support/memory-campaign-store.ts";
import { MemoryDefectStore } from "./support/memory-defect-store.ts";

/** No campaign. */
const NONE = new MemoryCampaignStore();

const TEST = { path: "apps/shop/tests/orders/listing/list-orders.spec.ts", title: "The orders are listed" };

/** The executions of the file of the test, the latest first, each with the verdict of the test and when it ran. */
function ran(...runs: readonly (readonly [string, ExecutionVerdict, string?])[]): {
  ofFile: () => Promise<TestExecution[]>;
  ofCampaign: () => Promise<Execution[]>;
} {
  return {
    ofCampaign: () => Promise.resolve([]),
    ofFile: () =>
      Promise.resolve(
        runs.map(
          ([ranAt, verdict, title = TEST.title], rank) =>
            ({ id: `e${rank}`, origin: "launch", ranAt, result: { ...TEST, title, verdict } }) as unknown as TestExecution,
        ),
      ),
  };
}

/** A clock that tells each hour of the day of the tests in turn, from ten. */
function hours(): () => Date {
  let hour = 10;
  return () => new Date(`2026-11-27T${String(hour++).padStart(2, "0")}:00:00.000Z`);
}

describe("the defects reported from tests that failed", () => {
  it("are kept open, the latest first, then fixed, closed or open again, each view counting its own", async () => {
    const defects = new Defects(new MemoryDefectStore(), ran(), NONE, hours());
    const first = await defects.report({ title: "The total is wrong", severity: "S2", description: "", test: TEST, execution: "e9" });
    assert.deepEqual(first, {
      id: "D-1",
      title: "The total is wrong",
      severity: "S2",
      description: "",
      test: TEST,
      execution: "e9",
      status: "open",
      openedAt: "2026-11-27T10:00:00.000Z",
      stage: "open",
      version: 1,
    });
    await defects.report({ title: "No paging", severity: "S4", description: "", test: TEST });
    assert.deepEqual((await defects.list()).counts, { open: 2, toReplay: 0, closed: 0 });
    const fixed = await defects.change("D-1", "fixed");
    assert.deepEqual([fixed.status, fixed.fixedAt, fixed.stage], ["fixed", "2026-11-27T12:00:00.000Z", "to_replay"]);
    // Moved where it stands already, it stays as it is.
    assert.equal((await defects.change("D-1", "fixed")).fixedAt, "2026-11-27T12:00:00.000Z");
    const closed = await defects.change("D-1", "closed");
    assert.deepEqual([closed.fixedAt, closed.closedAt, closed.stage], ["2026-11-27T12:00:00.000Z", "2026-11-27T13:00:00.000Z", "closed"]);
    await defects.change("D-2", "closed");
    // A defect closed is not fixed: it is opened again first.
    await assert.rejects(defects.change("D-2", "fixed"), new DefectRefusedError("The defect D-2 is closed: from there it can be open."));
    assert.deepEqual((await defects.list()).counts, { open: 0, toReplay: 0, closed: 2 });
    const again = await defects.change("D-1", "open");
    assert.deepEqual([again.status, again.fixedAt, again.closedAt, again.stage], ["open", undefined, undefined, "open"]);
    const list = await defects.list();
    assert.deepEqual([list.items.map(({ id }) => id), list.counts], [["D-2", "D-1"], { open: 1, toReplay: 0, closed: 1 }]);
    await assert.rejects(defects.change("D-9", "fixed"), UnknownDefectError);
  });

  it("refuse a move made from a version another move replaced, applying nothing, and say where the defect stands", async () => {
    const store = new MemoryDefectStore();
    const defects = new Defects(store, ran(), NONE, hours());
    await defects.report({ title: "The total is wrong", severity: "S2", description: "", test: TEST });
    const fixed = await defects.change("D-1", "fixed", 1);
    assert.equal(fixed.version, 2);
    // Moved where it stands already, it is no move: its version stays.
    assert.equal((await defects.change("D-1", "fixed", 2)).version, 2);
    await assert.rejects(defects.change("D-1", "closed", 1), new StaleVersionError("The defect D-1 is fixed", 1, 2));
    assert.equal((await store.get("D-1"))!.status, "fixed");
    // Another move kept between the read and the write is told the same way.
    const racing = new Defects(
      { list: () => store.list(), get: (id) => store.get(id), add: (report, at) => store.add(report, at), set: () => Promise.resolve(false) },
      ran(),
      NONE,
      hours(),
    );
    await assert.rejects(racing.change("D-1", "closed"), new StaleVersionError("The defect D-1 is fixed", 2, 2));
  });

  it("count a defect fixed with those closed once its test passed in an execution after the fix", async () => {
    const store = new MemoryDefectStore();
    const report = { title: "The total is wrong", severity: "S1" as const, description: "", test: TEST };
    await new Defects(store, ran(), NONE).report(report);
    await store.set({ ...(await store.get("D-1"))!, status: "fixed", fixedAt: "2026-11-27T12:00:00.000Z", version: 2 });
    // Before the fix, or another test of the file, or a failure, is no replay.
    const before = new Defects(
      store,
      ran(["2026-11-27T13:00:00.000Z", "failed"], ["2026-11-27T13:00:00.000Z", "passed", "Another test"], ["2026-11-27T11:00:00.000Z", "passed"]),
      NONE,
    );
    assert.equal((await before.list()).items[0]!.stage, "to_replay");
    const after = new Defects(store, ran(["2026-11-27T14:00:00.000Z", "passed"]), NONE);
    const list = await after.list();
    assert.deepEqual([list.items[0]!.stage, list.counts], ["replayed", { open: 0, toReplay: 0, closed: 1 }]);
  });

  it("tell, of an open defect, the campaigns not closed whose last run of its test failed, and none of a defect fixed or closed", async () => {
    const store = new MemoryDefectStore();
    const campaigns = new MemoryCampaignStore();
    const campaign = (id: string, status: Campaign["status"]): Campaign =>
      ({ id, name: `Release ${id}`, status, tests: [TEST], createdAt: "2026-11-27T09:00:00.000Z" }) as unknown as Campaign;
    for (const [id, status] of [
      ["c1", "in_progress"],
      ["c2", "ready"],
      ["c3", "closed"],
      ["c4", "in_progress"],
      ["c5", "planned"],
    ] as const)
      await campaigns.add(campaign(id, status));
    // The test failed last in c1, c3 and c5; it passed again in c2 after failing; c4 never ran it.
    const runs: Record<string, readonly (readonly [string, ExecutionVerdict])[]> = {
      c1: [["2026-11-27T10:00:00.000Z", "failed"]],
      c2: [
        ["2026-11-27T10:00:00.000Z", "failed"],
        ["2026-11-27T11:00:00.000Z", "passed"],
      ],
      c3: [["2026-11-27T10:00:00.000Z", "failed"]],
      c5: [["2026-11-27T10:00:00.000Z", "failed"]],
    };
    const executions = {
      ofFile: () => Promise.resolve([]),
      ofCampaign: (id: string) =>
        Promise.resolve(
          (runs[id] ?? []).map(
            ([ranAt, verdict], rank) =>
              ({ id: `${id}-${rank}`, origin: "campaign", ranAt, report: "", results: [{ ...TEST, project: "p", verdict, durationMs: 1 }] }) as Execution,
          ),
        ),
    };
    const defects = new Defects(store, executions, campaigns, hours());
    await defects.report({ title: "The total is wrong", severity: "S1", description: "", test: TEST });
    await defects.report({ title: "Another test", severity: "S2", description: "", test: { ...TEST, title: "Another" } });
    const listed = await defects.list();
    assert.deepEqual(
      listed.items.map(({ id, blocks }) => [id, blocks]),
      [
        ["D-2", undefined],
        ["D-1", [{ id: "c1", name: "Release c1" }]],
      ],
    );
    await defects.change("D-1", "fixed");
    assert.equal((await defects.list()).items[1]!.blocks, undefined);
  });
});
