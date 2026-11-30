import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { Logger } from "@nestjs/common";
import { SessionDatabase, type DatabaseEngine } from "@open-qa-stack/store/testing";
import { fixtureConfig } from "@open-qa-stack/testing/fixture-repository";
import { sessionsApi, type TestApi } from "../support/sessions-api.ts";
import type { Campaign, Problem, Schedule, ScheduleList } from "@open-qa-stack/domain/sessions";

const QUOTES = "apps/shop/tests/quotes.spec.ts";

/** Runs the routes of the schedules on one engine of database. */
export function schedulesApiSuite(engine: DatabaseEngine): void {
  let database: SessionDatabase;
  let repository: string;
  let api: TestApi;
  beforeAll(async () => {
    database = await SessionDatabase.create(engine, new Logger("Database"));
  });
  beforeEach(async () => {
    await database.clear();
    repository = mkdtempSync(join(tmpdir(), "oqas-api-schedules-"));
    writeFileSync(join(repository, "oqas.json"), fixtureConfig("http://127.0.0.1:9/v1", "http://127.0.0.1:9/"));
    mkdirSync(join(repository, "apps/shop/tests"), { recursive: true });
    writeFileSync(join(repository, QUOTES), 'test("Answer a quote", async () => {});\n');
    api = await sessionsApi({ database: database.url, repository, runs: { env: { SHOP_DB_URL: "postgres://shop@127.0.0.1:9/shop" } } });
  });
  afterEach(async () => {
    await api.close();
    rmSync(repository, { recursive: true, force: true });
  });
  afterAll(() => database.drop());

  /** Sends a request to the API, and gives its status and its body. */
  async function call(path: string, method = "GET", body?: unknown): Promise<{ status: number; body: unknown }> {
    const response = await fetch(`${api.url}${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    return { status: response.status, body: response.status === 204 ? undefined : await response.json() };
  }

  describe(`the schedules on ${engine.name}`, () => {
    it("are made, listed with their next occurrence, paused, resumed and removed", async () => {
      assert.deepEqual(await call("/schedules"), { status: 200, body: { items: [] } satisfies ScheduleList });
      const made = await call("/schedules", "POST", { name: " Nightly ", timing: { time: "03:12" }, environment: "local", paths: [QUOTES] });
      const schedule = made.body as Schedule;
      assert.deepEqual(
        [made.status, schedule.name, schedule.timing, schedule.environment, schedule.paths, schedule.active],
        [201, "Nightly", { time: "03:12" }, "local", [QUOTES], true],
      );
      const [listed] = ((await call("/schedules")).body as ScheduleList).items;
      assert.equal(listed?.id, schedule.id);
      assert.ok(listed?.next !== undefined && Date.parse(listed.next) > Date.now());
      const paused = await call(`/schedules/${schedule.id}/pause`, "POST");
      assert.deepEqual([paused.status, (paused.body as Schedule).active], [200, false]);
      assert.equal(((await call("/schedules")).body as ScheduleList).items[0]?.next, undefined);
      const resumed = await call(`/schedules/${schedule.id}/resumption`, "POST");
      assert.deepEqual([resumed.status, (resumed.body as Schedule).active], [200, true]);
      assert.deepEqual(await call(`/schedules/${schedule.id}`, "DELETE"), { status: 204, body: undefined });
      assert.deepEqual(((await call("/schedules")).body as ScheduleList).items, []);
    });

    it("launch the tests of a campaign the instance keeps", async () => {
      const campaign = (await call("/campaigns", "POST", { name: "Release", environment: "local" })).body as Campaign;
      const made = await call("/schedules", "POST", { name: "Release", timing: { time: "04:00", day: "friday" }, campaign: campaign.id });
      assert.deepEqual([made.status, (made.body as Schedule).campaign, (made.body as Schedule).timing.day], [201, campaign.id, "friday"]);
    });

    it("answer 404 for a schedule the instance does not keep, 422 for one that cannot be made, and 400 for a plan that is not one", async () => {
      const problem = async (path: string, method = "GET", body?: unknown) => {
        const { status, body: told } = await call(path, method, body);
        return [status, (told as Problem).code];
      };
      for (const [path, method] of [
        ["/schedules/nowhere/pause", "POST"],
        ["/schedules/nowhere/resumption", "POST"],
        ["/schedules/nowhere", "DELETE"],
      ] as const)
        assert.deepEqual(await problem(path, method), [404, "unknown_schedule"]);
      assert.deepEqual(await problem("/schedules", "POST", { name: "N", timing: { time: "25:00" } }), [422, "schedule_refused"]);
      assert.deepEqual(await problem("/schedules", "POST", { name: "N", timing: { time: "03:00" }, campaign: "nowhere" }), [422, "schedule_refused"]);
      assert.deepEqual(await problem("/schedules", "POST", { name: "N", timing: { time: "03:00" }, environment: "prod" }), [422, "schedule_refused"]);
      assert.deepEqual(await problem("/schedules", "POST", { name: "N", timing: "nightly" }), [400, "invalid_request"]);
    });
  });
}
