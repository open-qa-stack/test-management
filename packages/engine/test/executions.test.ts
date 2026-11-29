import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { UnknownExecutionError, type Execution } from "@open-qa-stack/domain";
import { Executions, FILE_EXECUTIONS_LIMIT } from "../src/index.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";

/** An execution of a session of design, at an hour of the morning, with the results given. */
const execution = (id: string, hour: number, results: Execution["results"] = []): Execution => ({
  id,
  origin: "design",
  ranAt: `2026-11-19T${String(hour).padStart(2, "0")}:00:00.000Z`,
  report: `${id}.json`,
  results,
});

/** A result of the test of the orders. */
const search = { path: "apps/shop/tests/orders/search.spec.ts", title: "Search an order", project: "shop", verdict: "passed", durationMs: 120 } as const;

describe("the operations on the executions of tests", () => {
  it("read the executions the store keeps a page at a time, the latest first", async () => {
    const store = new MemoryExecutionStore();
    for (const [id, hour] of [
      ["e1", 9],
      ["e2", 10],
      ["e3", 11],
    ] as const)
      await store.add(execution(id, hour));
    const executions = new Executions(store);
    assert.deepEqual(await executions.page({ limit: 2 }), { items: [execution("e3", 11), execution("e2", 10)], total: 3, start: 0, next: "e2" });
    assert.deepEqual(await executions.page({ limit: 2, before: "e2" }), { items: [execution("e1", 9)], total: 3, start: 2 });
  });

  it("read an execution by its identifier, and refuse one the store does not keep", async () => {
    const store = new MemoryExecutionStore();
    await store.add(execution("e1", 9, [search]));
    const executions = new Executions(store);
    assert.deepEqual(await executions.get("e1"), execution("e1", 9, [search]));
    await assert.rejects(executions.get("e2"), new UnknownExecutionError("e2"));
  });

  it("read what came of the tests of a file in its latest executions, as many as the limit says", async () => {
    const store = new MemoryExecutionStore();
    // One more execution than the limit, each kept after the one before it.
    for (let kept = 0; kept <= FILE_EXECUTIONS_LIMIT; kept += 1) await store.add(execution(`e${kept}`, 0, [search]));
    const read = await new Executions(store).ofFile(search.path);
    assert.deepEqual([read.length, read[0]?.id, read[0]?.result], [FILE_EXECUTIONS_LIMIT, `e${FILE_EXECUTIONS_LIMIT}`, search]);
  });

  it("read what came of each test the last time it ran", async () => {
    const store = new MemoryExecutionStore();
    await store.add(execution("e1", 9, [search]));
    await store.add(execution("e2", 10, [{ ...search, verdict: "failed" }]));
    assert.deepEqual(await new Executions(store).verdicts(), [
      { path: search.path, title: search.title, verdict: "failed", ranAt: "2026-11-19T10:00:00.000Z" },
    ]);
  });

  it("read the versions of the tests of a file, numbered by the digest of each test, the latest first", async () => {
    const store = new MemoryExecutionStore();
    await store.add(
      execution("e1", 9, [
        { ...search, testDigest: "d1" },
        { ...search, path: "apps/shop/tests/orders/pay.spec.ts", testDigest: "d1" },
      ]),
    );
    await store.add({ ...execution("e2", 10, [{ ...search, testDigest: "d1", committed: true }]), commit: "c2" });
    await store.add(execution("e3", 11, [{ ...search, testDigest: "d2", committed: false }]));
    assert.deepEqual(await new Executions(store).versions(search.path), [
      { path: search.path, title: search.title, number: 2, digest: "d2", since: "2026-11-19T11:00:00.000Z", executions: 1 },
      { path: search.path, title: search.title, number: 1, digest: "d1", commit: "c2", since: "2026-11-19T09:00:00.000Z", executions: 2 },
    ]);
  });
});

describe("the qualification of a failure by a person", () => {
  const failed = { ...search, verdict: "failed" } as const;
  const reading = {
    qualification: "probable_regression",
    confidence: 0.7,
    sources: [{ kind: "history", reference: "passed before" }],
    text: "It passed before.",
  } as const;

  it("keeps it after those before, on each project the test failed in, the reading left as it was and the verdict unchanged", async () => {
    const store = new MemoryExecutionStore();
    await store.add(
      execution("e1", 9, [
        { ...failed, reading },
        { ...failed, project: "shop-mobile" },
        { ...search, title: "Filter" },
      ]),
    );
    const clock = [new Date("2026-11-29T10:00:00.000Z"), new Date("2026-11-29T11:00:00.000Z")];
    const executions = new Executions(store, () => clock.shift()!);
    await executions.qualify("e1", { path: search.path, title: " Search an order ", qualification: "probable_regression" });
    const again = await executions.qualify("e1", {
      path: search.path,
      title: search.title,
      qualification: "intended_change",
      comment: " The heading was renamed. ",
    });
    assert.deepEqual(again.results[0]!.qualifications, [
      { qualification: "probable_regression", at: "2026-11-29T10:00:00.000Z" },
      { qualification: "intended_change", comment: "The heading was renamed.", at: "2026-11-29T11:00:00.000Z" },
    ]);
    assert.deepEqual([again.results[0]!.reading, again.results[0]!.verdict], [reading, "failed"]);
    assert.equal(again.results[1]!.qualifications?.length, 2);
    assert.equal(again.results[2]!.qualifications, undefined);
  });

  it("is refused, with what to do, when what is asked is not valid or the execution has no such failed test, and for an execution it does not keep", async () => {
    const store = new MemoryExecutionStore();
    await store.add(execution("e1", 9, [failed, { ...search, title: "Filter" }]));
    const executions = new Executions(store);
    await assert.rejects(executions.qualify("e1", { path: search.path, title: search.title, qualification: "broken" }), {
      name: "QualificationRefusedError",
      message: /^A failure is qualified as one of probable_regression/,
    });
    await assert.rejects(executions.qualify("e1", { path: search.path, title: "Filter", qualification: "flaky_test" }), {
      name: "QualificationRefusedError",
      message: "The execution e1 has no failed test apps/shop/tests/orders/search.spec.ts › Filter: only a failure is qualified.",
    });
    await assert.rejects(executions.qualify("e9", { path: search.path, title: search.title, qualification: "flaky_test" }), UnknownExecutionError);
  });
});
