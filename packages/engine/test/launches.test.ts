import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILE_NAME, InvalidConfigurationError, LaunchRefusedError, launchProgress, type EndedLaunch } from "@open-qa-stack/domain";
import { MODEL, chain } from "@open-qa-stack/testing/test-repository";
import { afterEach, describe, it } from "vitest";
import { KeptMemories, answer, toolCalls } from "@open-qa-stack/testing";
import { Configuration, NoRepositoryError, Sessions, liveRuntime } from "../src/index.ts";
import { MemoryDomainSettingStore } from "./support/memory-domain-setting-store.ts";
import { eventually } from "./support/eventually.ts";
import { designDoor, ENV, Hosted } from "./support/hosted.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";
import { MemoryDocumentStore } from "./support/memory-document-store.ts";
import { MemoryExecutionStore } from "./support/memory-execution-store.ts";
import { MemorySessionStore } from "./support/memory-session-store.ts";
import { RecordingLogger } from "./support/recording-logger.ts";
import { MemoryLessonStore } from "./support/memory-lesson-store.ts";

/** A file of tests of the repository, as a launch names it. */
const SEARCH = "apps/shop/tests/search.spec.ts";

let hosted: Hosted;
afterEach(() => hosted.close());

/** The test repository of the host, with a file of tests in it. */
function withTests(root: string): void {
  mkdirSync(join(root, "apps/shop/tests"), { recursive: true });
  writeFileSync(join(root, SEARCH), 'import { test } from "@playwright/test";\n\ntest("the test", async () => {});\n');
}

/** Waits until the launch under way ended, and gives how. */
function lastLaunch(sessions: Sessions): Promise<EndedLaunch> {
  return eventually(async () => {
    const { running, last } = await sessions.launches();
    assert.ok(running === undefined && last !== undefined);
    return last;
  });
}

describe("tests launched as they are, with no agent", () => {
  it("run the files named in the environment the configuration declares, and keep their execution as a manual one", async () => {
    const seen: (readonly string[])[] = [];
    hosted = await Hosted.create([], { before: (step) => void seen.push(step.command) });
    withTests(hosted.root);
    assert.deepEqual(await hosted.sessions.launches(), {});
    const launch = await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    assert.deepEqual({ ...launch, startedAt: "" }, { startedAt: "", environment: "local", paths: [SEARCH] });
    assert.deepEqual(await hosted.sessions.launches(), { running: launch });
    const ended = await lastLaunch(hosted.sessions);
    const { items } = await hosted.executions.page({ limit: 10 });
    assert.equal(items.length, 1);
    const [execution] = items;
    assert.deepEqual(ended, { ...launch, endedAt: ended.endedAt, execution: execution!.id });
    assert.deepEqual([execution!.origin, execution!.environment], ["manual", "local"]);
    assert.equal(execution!.sessionId, undefined);
    assert.deepEqual(
      execution!.results.map(({ title, verdict }) => [title, verdict]),
      [["the test", "passed"]],
    );
    assert.deepEqual(hosted.logger.lines, [], "a launch that kept its execution says nothing");
    assert.ok(
      seen.some((command) => command.includes("--retries=1")),
      "a test that fails is run once more",
    );
  });

  it("keep their execution as one from the schedule that launched them", async () => {
    hosted = await Hosted.create([]);
    withTests(hosted.root);
    const launch = await hosted.sessions.launch({ paths: [SEARCH], environment: "local", schedule: "s1" });
    assert.equal(launch.schedule, "s1");
    const ended = await lastLaunch(hosted.sessions);
    const execution = await hosted.executions.get(ended.execution!);
    assert.deepEqual([execution?.origin, execution?.scheduleId, execution?.campaignId], ["schedule", "s1", undefined]);
  });

  it("have the tests that failed read by the analyst once their execution is kept, the readings kept with it", async () => {
    const reading = {
      path: SEARCH,
      title: "the test",
      qualification: "probable_regression",
      confidence: 0.8,
      sources: [{ kind: "history", reference: "passed in every run before" }],
      text: "It passed before and nothing in it changed.",
    };
    hosted = await Hosted.create(
      [{ body: toolCalls(MODEL, [{ id: "r1", name: "give_readings", arguments: { readings: [reading] } }]) }, { body: answer(MODEL, "Done.") }],
      {
        script: { final: () => "unexpected" },
      },
    );
    withTests(hosted.root);
    await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    const ended = await lastLaunch(hosted.sessions);
    const execution = await hosted.executions.get(ended.execution!);
    const { path: _path, title: _title, ...read } = reading;
    assert.deepEqual(
      execution!.results.map(({ verdict, reading: kept }) => [verdict, kept]),
      [["failed", read]],
    );
    // The analyst was given the test with what came of it and its file, in the language of the configuration.
    const request = JSON.stringify(hosted.server.requests[0]!.body);
    assert.ok(request.includes("One test failed in a run against the environment local."), request);
    assert.ok(request.includes("History, latest first: never run before."));
  });

  it("open the session that brings up to date the tests the analyst read as an intended change, and say in the log when it cannot be opened", async () => {
    const reading = {
      path: SEARCH,
      title: "the test",
      qualification: "intended_change",
      confidence: 0.9,
      sources: [{ kind: "failure", reference: "expected Orders, received Commands" }],
      text: "The heading was renamed on purpose.",
    };
    const replies = () => [
      { body: toolCalls(MODEL, [{ id: "r1", name: "give_readings", arguments: { readings: [reading] } }]) },
      { body: answer(MODEL, "Done.") },
    ];
    hosted = await Hosted.create(replies(), { script: { final: () => "unexpected" } });
    withTests(hosted.root);
    await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    await lastLaunch(hosted.sessions);
    const [opened] = await eventually(async () => {
      const sessions = await hosted.store.sessions();
      assert.equal(sessions.length, 1);
      return sessions;
    });
    assert.deepEqual(
      [opened!.environment, opened!.request],
      [
        "local",
        `Repair these tests: they failed because the application changed on purpose, as the failure analyst read it, and each must follow the change.\n- ${SEARCH} › the test: The heading was renamed on purpose.\nKeep to what each verifies: change only what the application changed.`,
      ],
    );
    await hosted.close();
    hosted = await Hosted.create([...replies(), ...replies()], { script: { final: () => "unexpected" } });
    // A store refuses with an error, or with what is no error, which is told as it is.
    let refusal: unknown = new Error("the store is full");
    hosted.store.before = (command) => (command === "ask" ? Promise.reject(refusal as Error) : undefined);
    withTests(hosted.root);
    for (const told of ["the store is full", "the disk is gone"]) {
      await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
      await lastLaunch(hosted.sessions);
      await eventually(() => assert.equal(hosted.logger.lines.at(-1), `warn The tests the application changed under could not be brought up to date: ${told}`));
      refusal = "the disk is gone";
    }
  });

  it("leave a failed test without a reading, and say why, when the model cannot be reached", async () => {
    hosted = await Hosted.create([], {
      script: { final: () => "unexpected" },
      host: { openRuntime: () => Promise.reject(new Error("no model here")) },
    });
    withTests(hosted.root);
    await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    const execution = await hosted.executions.get((await lastLaunch(hosted.sessions)).execution!);
    assert.deepEqual(execution!.results[0]!.reading, { unavailable: "The model could not be reached: no model here" });
  });

  it("end as they ended when the analysis fails after it kept its readings", async () => {
    hosted = await Hosted.create(
      Array.from({ length: 4 }, () => ({ body: answer(MODEL, "Done.") })),
      {
        script: { final: () => "unexpected" },
        host: {
          openRuntime: async (config) => {
            const open = await liveRuntime(config, {});
            return { runtime: open.runtime, close: () => open.close().then(() => Promise.reject(new Error("the gateway hangs"))) };
          },
        },
      },
    );
    withTests(hosted.root);
    await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    const ended = await lastLaunch(hosted.sessions);
    assert.equal(ended.failure, undefined);
    const execution = await hosted.executions.get(ended.execution!);
    assert.deepEqual(execution!.results[0]!.reading, { unavailable: "The analyst gave no reading of this test." });
  });

  it("tell how far they went while they run: how many tests, then each one the runner finished", async () => {
    let progress = "";
    const door = designDoor();
    // The run is held once the runner started, after it wrote that it runs one test, and before it finished it.
    hosted = await Hosted.create([], {
      before: async (step) => {
        const file = step.env?.["OQAS_PROGRESS_FILE"];
        if (file === undefined || step.command.includes("--list")) return;
        progress = file;
        writeFileSync(file, `${JSON.stringify({ total: 1 })}\n`);
        await door.hold({ command: ["npm", "ci"] });
      },
    });
    withTests(hosted.root);
    const launch = await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    assert.deepEqual(await hosted.sessions.launches(), { running: launch }, "nothing is told before the runner started");
    await door.reached;
    assert.match(progress, /\/\.oqas\/launches\/launch-[\d-]+T[\d-]+Z\/progress\.jsonl$/);
    assert.deepEqual(await hosted.sessions.launches(), { running: { ...launch, progress: { total: 1, finished: [] } } });
    door.open();
    await lastLaunch(hosted.sessions);
    assert.deepEqual(launchProgress(readFileSync(progress, "utf8")), { total: 1, finished: [{ path: SEARCH, title: "the test", verdict: "passed" }] });
  });

  it("take the turn of the sessions: refused while a session runs, and a session opened while they run waits until they ended", async () => {
    const door = designDoor();
    hosted = await Hosted.create(chain(), { before: door.hold });
    withTests(hosted.root);
    const opened = await hosted.sessions.open({ request: "Test the orders.", environment: "local" });
    await door.reached;
    await assert.rejects(hosted.sessions.launch({}), (error) => error instanceof LaunchRefusedError && /A session runs its tests/.test(error.message));
    door.open();
    await hosted.ended(opened.id);

    const held = designDoor();
    const again = await Hosted.create([], { before: held.hold });
    try {
      withTests(again.root);
      await again.sessions.launch({ paths: [SEARCH], environment: "local" });
      await held.reached;
      await assert.rejects(again.sessions.launch({}), (error) => error instanceof LaunchRefusedError && /launched already run/.test(error.message));
      const waiting = await again.sessions.open({ request: "Test the orders.", environment: "nowhere" });
      assert.equal(waiting.state, "queued");
      held.open();
      await lastLaunch(again.sessions);
      assert.equal((await again.ended(waiting.id)).state, "interrupted");
    } finally {
      await again.close();
    }
  });

  it("are refused at once when the environment is not declared, when the configuration is not valid, or when the host has no test repository", async () => {
    hosted = await Hosted.create([]);
    await assert.rejects(
      hosted.sessions.launch({ environment: "nowhere" }),
      (error) => error instanceof LaunchRefusedError && error.message === "The environment nowhere is not declared: the configuration declares local, staging.",
    );
    await assert.rejects(
      hosted.sessions.launch({}),
      (error) =>
        error instanceof LaunchRefusedError && error.message === "Several environments are declared (local, staging): name the one the tests run against.",
    );
    // An environment where an application forbids running tests refuses a launch before it starts.
    const file = join(hosted.root, CONFIG_FILE_NAME);
    const config = JSON.parse(readFileSync(file, "utf8")) as { applications: { environments: { name: string; allow?: unknown }[] }[] };
    config.applications[0]!.environments.find(({ name }) => name === "local")!.allow = { run: false };
    writeFileSync(file, JSON.stringify(config));
    await hosted.settings.synchronise();
    await assert.rejects(
      hosted.sessions.launch({ environment: "local" }),
      (error) => error instanceof LaunchRefusedError && error.message.startsWith("Running tests is not allowed on the environment local of "),
    );
    const unset = await Hosted.create([], { host: { env: {} } });
    try {
      await assert.rejects(unset.sessions.launch({ environment: "local" }), (error) => error instanceof InvalidConfigurationError);
    } finally {
      await unset.close();
    }
    const none = new Sessions({
      memory: new KeptMemories(),
      lessons: new MemoryLessonStore(),
      domainSettings: new MemoryDomainSettingStore(),
      store: new MemorySessionStore(),
      configuration: new Configuration(new MemoryConfigurationStore(), undefined),
      documents: new MemoryDocumentStore(),
      executions: new MemoryExecutionStore(),
      repository: undefined,
      env: ENV,
      logger: new RecordingLogger(),
      takesOver: false,
    });
    await assert.rejects(none.launch({}), (error) => error instanceof NoRepositoryError);
    assert.deepEqual(await hosted.sessions.launches(), {});
  });

  it("end with no execution, and say why, when the tests could not run: nothing to install them with, an environment that does not answer, a store that refuses", async () => {
    hosted = await Hosted.create([]);
    rmSync(join(hosted.root, "package-lock.json"), { force: true });
    // A configuration of one environment: the launch need not name it.
    const config = JSON.parse(readFileSync(join(hosted.root, CONFIG_FILE_NAME), "utf8")) as {
      applications: { environments: { name: string }[] }[];
      knowledge: { attachments: { environment: string }[] }[];
    };
    for (const application of config.applications) application.environments = application.environments.filter(({ name }) => name === "local");
    config.knowledge = config.knowledge.filter(({ attachments }) => attachments.every(({ environment }) => environment === "local"));
    writeFileSync(join(hosted.root, CONFIG_FILE_NAME), JSON.stringify(config));
    // With no runner of its own, the host runs the commands in the test repository: none runs without a lockfile.
    const logger = new RecordingLogger();
    const local = new Sessions({
      memory: new KeptMemories(),
      lessons: new MemoryLessonStore(),
      domainSettings: new MemoryDomainSettingStore(),
      store: new MemorySessionStore(),
      configuration: new Configuration(new MemoryConfigurationStore(), hosted.root),
      documents: new MemoryDocumentStore(),
      executions: new MemoryExecutionStore(),
      repository: hosted.root,
      env: ENV,
      logger,
      takesOver: false,
    });
    const launch = await local.launch({});
    assert.equal(launch.environment, "local");
    const unprepared = await lastLaunch(local);
    assert.deepEqual(unprepared, {
      ...launch,
      endedAt: unprepared.endedAt,
      failure: "package-lock.json is missing, cannot be read, or does not install @playwright/test.",
    });
    assert.match(logger.lines.join("\n"), /^warn The tests launched at .* kept no execution: package-lock\.json is missing/);

    const silent = await Hosted.create([]);
    try {
      withTests(silent.root);
      await silent.sessions.launch({ paths: [SEARCH], environment: "staging" });
      assert.match(String((await lastLaunch(silent.sessions)).failure), /http:\/\/127\.0\.0\.1:1/);
      await silent.sessions.launch({ environment: "staging" });
      assert.equal((await lastLaunch(silent.sessions)).failure, "The runner wrote no report.");
      assert.deepEqual((await silent.executions.page({ limit: 10 })).items, []);
    } finally {
      await silent.close();
    }

    const store = new MemoryExecutionStore();
    const refusing = await Hosted.create([], { host: { executions: store } });
    try {
      withTests(refusing.root);
      store.refusal = new Error("The store is full.");
      await refusing.sessions.launch({ paths: [SEARCH], environment: "local" });
      assert.equal((await lastLaunch(refusing.sessions)).failure, "The store is full.");
      store.refusal = "full";
      await refusing.sessions.launch({ paths: [SEARCH], environment: "local" });
      assert.equal((await lastLaunch(refusing.sessions)).failure, "full");
    } finally {
      await refusing.close();
    }
  });

  it("are waited for when the host stops, which refuses any other", async () => {
    const door = designDoor();
    hosted = await Hosted.create([], { before: door.hold });
    withTests(hosted.root);
    await hosted.sessions.launch({ paths: [SEARCH], environment: "local" });
    await door.reached;
    const stopped = hosted.sessions.stop(60_000);
    await assert.rejects(hosted.sessions.launch({}), (error) => error instanceof LaunchRefusedError);
    door.open();
    assert.equal(await stopped, true);
    assert.equal((await lastLaunch(hosted.sessions)).execution !== undefined, true);
    await assert.rejects(
      hosted.sessions.launch({ environment: "local" }),
      (error) => error instanceof LaunchRefusedError && /The instance stops/.test(error.message),
    );
  });
});
