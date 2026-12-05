import { campaignCounts } from "@open-qa-stack/domain/sessions";
import type {
  Campaign,
  CampaignProgress,
  DefectReport,
  DefectStatus,
  Execution,
  FailureQualification,
  ListedDefect,
  LaunchState,
  RepositoryTest,
  ScheduleOverview,
  SchedulePlan,
  TestChange,
  TestExecution,
  TestReading,
  TestVersion,
} from "@open-qa-stack/domain/sessions";
import type { Api } from "../built-console.ts";
import { ConfiguredInstance } from "../configuration/configured-instance.ts";
import { PROGRESS } from "../campaigns/campaigns-fixture.ts";
import { EXECUTIONS } from "../executions/executions-fixture.ts";
import { DETAIL, READING, SOURCE, TESTS } from "./tests-fixture.ts";

/** A capture, as the instance serves one: what it shows does not matter to the screen. */
const PIXEL = "";

/** The API of an instance whose test repository holds the tests and the executions of the fixtures, beside the configuration and the sessions of a configured instance. */
export class ListedInstance {
  /** The configuration and the sessions of the instance. */
  public readonly configured = new ConfiguredInstance();
  /** The tests of its repository. */
  public tests: readonly RepositoryTest[] = TESTS;

  /** The executions of its tests, the latest first. */
  public executions: readonly Execution[] = EXECUTIONS;

  /** The execution a page of them ends with, when one comes after it. */
  public next: string | undefined = "older";

  /** The versions of the tests of a file, the latest first. */
  public versions: readonly TestVersion[] = [];

  /** The test of the policies read in steps, from the run of an execution, which kept a trace of it. */
  public reading: TestReading = { ...READING, ranAt: "2026-11-19T10:00:05.000Z", traced: true };

  /** The campaigns of the instance, each with what came of its tests, the latest planned first. */
  public campaigns: CampaignProgress[] = [PROGRESS];

  /** The launch of tests that runs, and the last one that ended. */
  public launches: LaunchState = {};

  /** The scheduled launches of the instance, the latest made first. */
  public schedules: ScheduleOverview[] = [];

  /** The code the instance refuses the next schedule with, once; none to take it. */
  public scheduleRefusal: string | undefined;

  /** The code the instance refuses the next change of a campaign with, once; none to take it. */
  public refusal: string | undefined;

  /** Whether the configuration cannot be read. */
  public unconfigured = false;

  /** Whether the tests of the repository cannot be read. */
  public untested = false;

  /** The changes the console asked of the tests, in order. */
  public readonly changes: TestChange[] = [];

  /** The code the instance refuses the next change of a test with, once; none to take it. */
  public changeRefusal: string | undefined;

  /** The defects reported from its tests, the latest first. */
  public defects: ListedDefect[] = [];

  /** The code the instance refuses the next report or move of a defect with, once; none to take it. */
  public defectRefusal: string | undefined;

  /** Why the instance refuses the next recording of a run, once; none keeps it. */
  public recordRefusal: string | undefined;

  /** The problem the next qualification of a failure is refused with, once; none keeps it. */
  public qualificationRefusal: string | undefined;

  /** Keeps a qualification of a failure of an execution after those before, unless it is refused once. */
  #qualified(path: string, body: string): { status: number; body: string } {
    const refusal = this.qualificationRefusal;
    this.qualificationRefusal = undefined;
    if (refusal !== undefined) return { status: 422, body: JSON.stringify({ code: refusal, message: "No such failed test." }) };
    const id = decodeURIComponent(/^\/api\/executions\/([^/]+)\/qualifications$/.exec(path)![1]!);
    const { title, qualification, comment } = JSON.parse(body) as { title: string; qualification: FailureQualification; comment?: string };
    const kept = { qualification, ...(comment === undefined ? {} : { comment }), at: "2026-11-20T11:00:00.000Z" };
    this.executions = this.executions.map((execution) =>
      execution.id !== id
        ? execution
        : {
            ...execution,
            results: execution.results.map((result) =>
              result.title === title ? { ...result, qualifications: [...(result.qualifications ?? []), kept] } : result,
            ),
          },
    );
    return { status: 201, body: JSON.stringify(this.executions.find((execution) => execution.id === id)) };
  }

  /** Keeps a run as the recording `r1`, unless it is refused once. */
  #recorded(): { status: number; body: string } {
    const refusal = this.recordRefusal;
    this.recordRefusal = undefined;
    if (refusal !== undefined) return { status: 422, body: JSON.stringify({ code: "browsing_refused", detail: refusal }) };
    const recording = {
      id: "r1",
      application: "policy-management",
      environment: "local",
      startedAt: "2026-11-19T10:00:05.000Z",
      stoppedAt: "2026-11-19T10:00:06.000Z",
      steps: [],
    };
    return { status: 201, body: JSON.stringify(recording) };
  }

  /** Answers what is asked of the defects; `undefined` for any other path. */
  #defectsApi(path: string, method: string, body: string | undefined): { status: number; body: string } | undefined {
    if (path === "/api/defects" && method === "GET") {
      const count = (...stages: string[]) => this.defects.filter(({ stage }) => stages.includes(stage)).length;
      return {
        status: 200,
        body: JSON.stringify({ items: this.defects, counts: { open: count("open"), toReplay: count("to_replay"), closed: count("closed", "replayed") } }),
      };
    }
    const id = /^\/api\/defects(?:\/([^/]+))?$/.exec(path)?.[1];
    if (!path.startsWith("/api/defects")) return undefined;
    const refusal = this.defectRefusal;
    this.defectRefusal = undefined;
    if (refusal !== undefined) return { status: 404, body: JSON.stringify({ code: refusal, detail: "No." }) };
    if (id === undefined) {
      const report = JSON.parse(body!) as DefectReport;
      const defect: ListedDefect = {
        ...report,
        id: `D-${this.defects.length + 1}`,
        status: "open",
        openedAt: "2026-11-27T10:00:00.000Z",
        stage: "open",
        version: 1,
      };
      this.defects = [defect, ...this.defects];
      return { status: 201, body: JSON.stringify(defect) };
    }
    const { status } = JSON.parse(body!) as { status: DefectStatus };
    const stage = status === "fixed" ? "to_replay" : status;
    this.defects = this.defects.map((defect) => (defect.id === decodeURIComponent(id) ? { ...defect, status, stage, version: defect.version + 1 } : defect));
    return { status: 200, body: JSON.stringify(this.defects.find((defect) => defect.id === decodeURIComponent(id))) };
  }

  /** Answers a change of a test: refused once when the test asks it, otherwise the test as its file would tell it. */
  #changed(body: string): { status: number; body: string } {
    const change = JSON.parse(body) as TestChange;
    const refusal = this.changeRefusal;
    this.changeRefusal = undefined;
    if (refusal !== undefined) return { status: 422, body: JSON.stringify({ code: refusal, detail: "No." }) };
    this.changes.push(change);
    const at = this.tests.findIndex((test) => test.path === change.path && test.title === change.title);
    const test = this.tests[at]!;
    const edit = change.change;
    const changed: RepositoryTest =
      "title" in edit
        ? { ...test, title: edit.title }
        : { ...test, steps: test.steps.map((step, rank) => (rank === edit.step - 1 ? `${edit.step}. ${edit.text}` : step)) };
    this.tests = this.tests.with(at, changed);
    return { status: 200, body: JSON.stringify(changed) };
  }

  /** Answers a change of a campaign: refused once when the test asks it, otherwise the campaign as the change leaves it. */
  #change(id: string, change: (campaign: Campaign) => Campaign): { status: number; body: string } {
    const refusal = this.refusal;
    this.refusal = undefined;
    if (refusal !== undefined) return { status: 409, body: JSON.stringify({ code: refusal, detail: "No." }) };
    const index = this.campaigns.findIndex(({ campaign }) => campaign.id === id);
    const campaign = change(this.campaigns[index]!.campaign);
    this.campaigns[index] = { ...this.campaigns[index]!, campaign };
    return { status: 200, body: JSON.stringify(campaign) };
  }

  /** What the API answers of the campaigns and the launches; `undefined` for any other path. */
  #campaignsApi(path: string, method: string, body: string | undefined): { status: number; body: string } | undefined {
    if (path === "/api/launches" && method === "POST") {
      const refusal = this.refusal;
      this.refusal = undefined;
      if (refusal !== undefined) return { status: 409, body: JSON.stringify({ code: refusal, detail: "No." }) };
      const request = JSON.parse(body!) as { paths: string[]; environment?: string };
      this.launches = { running: { startedAt: "2026-11-20T10:01:00.000Z", environment: request.environment ?? "local", paths: request.paths } };
      return { status: 202, body: JSON.stringify(this.launches.running) };
    }
    if (path === "/api/launches") return { status: 200, body: JSON.stringify(this.launches) };
    if (path === "/api/campaigns" && method === "POST") {
      const refusal = this.refusal;
      this.refusal = undefined;
      if (refusal !== undefined) return { status: 400, body: JSON.stringify({ code: refusal, detail: "No." }) };
      const plan = JSON.parse(body!) as { name: string; environment: string };
      const campaign: Campaign = {
        id: `c${this.campaigns.length + 1}`,
        name: plan.name,
        environment: plan.environment,
        status: "planned",
        createdAt: "2026-11-20T10:00:00.000Z",
        tests: [],
      };
      this.campaigns.unshift({ campaign, results: [] });
      return { status: 201, body: JSON.stringify(campaign) };
    }
    if (path === "/api/campaigns")
      return {
        status: 200,
        body: JSON.stringify({ items: this.campaigns.map(({ campaign, results }) => ({ ...campaign, counts: campaignCounts(results) })) }),
      };
    const [, id, gesture] = /^\/api\/campaigns\/([^/]+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (id === undefined) return undefined;
    const found = this.campaigns.find(({ campaign }) => campaign.id === id);
    if (found === undefined) return { status: 404, body: JSON.stringify({ code: "unknown_campaign" }) };
    if (gesture === "tests") {
      const { tests } = JSON.parse(body!) as { tests: { path: string; title: string }[] };
      const answer = this.#change(id, (campaign) => ({ ...campaign, tests }));
      const at = this.campaigns.findIndex(({ campaign }) => campaign.id === id);
      if (answer.status === 200) this.campaigns[at] = { ...this.campaigns[at]!, results: tests.map((test) => ({ ...test, verdict: "not_run" })) };
      return answer;
    }
    if (gesture === "readiness") return this.#change(id, (campaign) => ({ ...campaign, status: "ready" }));
    if (gesture === "launches") {
      const answer = this.#change(id, (campaign) => ({ ...campaign, status: "in_progress" }));
      const paths = found.results.map(({ path }) => path);
      // The launch that runs has finished its first test.
      const progress = { total: paths.length, finished: [{ path: paths[0]!, title: found.results[0]!.title, verdict: "passed" as const }] };
      if (answer.status === 200)
        this.launches = { running: { startedAt: "2026-11-20T10:01:00.000Z", environment: found.campaign.environment, paths, campaign: id, progress } };
      return answer.status === 200 ? { status: 202, body: JSON.stringify(this.launches.running) } : answer;
    }
    if (gesture === "closure") return this.#change(id, (campaign) => ({ ...campaign, status: "closed", closedAt: "2026-11-20T11:00:00.000Z" }));
    return { status: 200, body: JSON.stringify(found) };
  }

  /** What the API answers of the scheduled launches; `undefined` for any other path. */
  #schedulesApi(path: string, method: string, body: string | undefined): { status: number; body: string } | undefined {
    if (path === "/api/schedules" && method === "POST") {
      const refusal = this.scheduleRefusal;
      this.scheduleRefusal = undefined;
      if (refusal !== undefined) return { status: 422, body: JSON.stringify({ code: refusal, detail: "No." }) };
      const plan = JSON.parse(body!) as SchedulePlan;
      const schedule = { ...plan, id: `s${this.schedules.length + 1}`, active: true, createdAt: "2026-11-30T09:00:00.000Z", next: "2026-12-01T02:00:00.000Z" };
      this.schedules.unshift(schedule);
      return { status: 201, body: JSON.stringify(schedule) };
    }
    if (path === "/api/schedules") return { status: 200, body: JSON.stringify({ items: this.schedules }) };
    const [, id, gesture] = /^\/api\/schedules\/([^/]+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (id === undefined) return undefined;
    if (method === "DELETE") {
      this.schedules = this.schedules.filter((schedule) => schedule.id !== id);
      return { status: 204, body: "" };
    }
    const active = gesture === "resumption";
    this.schedules = this.schedules.map((schedule) => (schedule.id === id ? { ...schedule, active } : schedule));
    return { status: 200, body: JSON.stringify(this.schedules.find((schedule) => schedule.id === id)) };
  }

  /** What came of the tests of a file in each execution, the latest first: its results in the executions. */
  #ofFile(): readonly TestExecution[] {
    return this.executions.flatMap(({ report: _report, results, ...head }) => results.map((result) => ({ ...head, result })));
  }

  /** What the API answers. */
  public readonly api: Api = (request) => {
    const campaigns = this.#campaignsApi(request.path, request.method, request.body);
    if (campaigns !== undefined) return campaigns;
    const schedules = this.#schedulesApi(request.path, request.method, request.body);
    if (schedules !== undefined) return schedules;
    const defects = this.#defectsApi(request.path, request.method, request.body);
    if (defects !== undefined) return defects;
    if (request.path === "/api/configuration" && this.unconfigured) return { status: 503, body: JSON.stringify({ code: "unavailable" }) };
    if (request.path === "/api/tests" && request.method === "PATCH") return this.#changed(request.body!);
    if (request.path.endsWith("/qualifications") && request.method === "POST") return this.#qualified(request.path, request.body!);
    if (request.path === "/api/tests" && this.untested) return { status: 503, body: JSON.stringify({ code: "unavailable" }) };
    if (request.path === "/api/tests") return { status: 200, body: JSON.stringify({ items: this.tests }) };
    if (request.path === "/api/tests/source") return { status: 200, body: JSON.stringify({ path: DETAIL.path, content: SOURCE }) };
    if (request.path === "/api/tests/reading") return { status: 200, body: JSON.stringify(this.reading) };
    if (request.path === "/api/tests/recording" && request.method === "POST") return this.#recorded();
    if (request.path === "/api/executions")
      return {
        status: 200,
        body: JSON.stringify({ items: this.executions, total: this.executions.length, start: 0, ...(this.next === undefined ? {} : { next: this.next }) }),
      };
    if (request.path.startsWith("/api/executions/")) {
      const execution = this.executions.find(({ id }) => request.path === `/api/executions/${id}`);
      return execution === undefined ? { status: 404, body: JSON.stringify({ code: "unknown_execution" }) } : { status: 200, body: JSON.stringify(execution) };
    }
    if (request.path === "/api/tests/executions") return { status: 200, body: JSON.stringify({ items: this.#ofFile() }) };
    if (request.path === "/api/tests/verdicts") {
      const items = this.executions.flatMap(({ ranAt, environment, results }) =>
        results
          .filter(({ verdict }) => verdict !== "skipped")
          .map(({ path, title, verdict, failure }) => ({ path, title, verdict, ranAt, environment, ...(failure === undefined ? {} : { failure }) })),
      );
      return { status: 200, body: JSON.stringify({ items }) };
    }
    if (request.path === "/api/tests/versions") return { status: 200, body: JSON.stringify({ items: this.versions }) };
    if (request.path === "/api/tests/capture") return { status: 200, contentType: "image/png", body: PIXEL };
    return this.configured.api(request);
  };
}
