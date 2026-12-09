# Executions

**English** · [Français](../../fr/api/executions.md)

An execution is one run of the Playwright tests of the test repository, with what came of each test. The instance keeps every execution in its database, so you can see what passed, what failed and why, and compare a test with its last run. These routes are the operations of the engine on executions, put into HTTP.

```http
GET /api/executions?outcome=failing&limit=10
```

This lists the ten latest executions where at least one test failed.

## Where an execution comes from

Its `origin` says where it comes from:

| `origin` | Where it comes from |
|---|---|
| `design` | A design session ran the tests it wrote. The execution is kept from the report of the runner, before the session ends. |
| `manual` | A person [launched tests](#launching-tests): tests of the repository run again as they are, with no agent. |
| `campaign` | A [campaign](campaigns.md) launched its tests. |
| `schedule` | A [schedule](schedules.md) launched them. |

The runs the test repository made before the instance kept its executions, the folders `<stateDir>/runs/run-<date>/`, are taken in when the API starts, once each. They are dated by the start of their run, belong to no session, and keep no version, since the commit and the files of that time are gone.

## How a test is named and versioned

A test is named by the path of its file, relative to the root of the test repository, and by its titles: those of the `describe` blocks that hold it, then its own.

Each result also keeps the version the test ran at:

- the commit the test repository was at;
- the SHA-256 of the file of the test, which reveals a change that was not committed yet;
- the SHA-256 of the test itself, read as code without its comments or its layout, and whether the test was the same in the commit;
- the [version of the test](tests.md#the-versions-of-a-test) it ran at, which the instance numbers by that digest.

## Routes

| Route | Answer |
|---|---|
| `GET /api/executions[?limit=<n>&before=<id>&outcome=<outcome>&origin=<origin>&campaign=<id>&since=<date>]` | A page of the executions, the latest first, each with what came of each of its tests. |
| `GET /api/executions/<id>` | One execution, with what came of each of its tests. |
| `POST /api/executions/<id>/qualifications` | [Qualifies the failure](#qualifying-a-failure) of a test of the execution; `201` with the execution. |
| `POST /api/launches` | Launches tests of the repository as they are; `202` with the launch, which runs. |
| `GET /api/launches` | The launch that runs, and the last one that ended, with the execution it kept. |

- Every reading, and a qualification, is answered with `cache-control: no-store`.
- Every answer that is not a success is a [problem](sessions.md#problems).
- The shapes of the bodies are the types `ExecutionList` and `Execution` of `@open-qa-stack/domain/sessions`. A client ignores a field it does not know.
- What came of the tests of one file in each execution is on the page of [the tests](tests.md#the-executions-of-a-test).

## The executions

```http
GET /api/executions?limit=25
```

```json
{
  "items": [
    {
      "id": "5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44",
      "origin": "design",
      "sessionId": "8d3f1a52-0c4e-4b8a-9e61-7f2a5c9d0b13",
      "ranAt": "2026-11-19T10:00:05.000Z",
      "commit": "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2",
      "report": ".oqas/runs/run-2026-11-19T10-00-00-000Z/report.json",
      "results": [
        {
          "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
          "title": "Display the detail of a policy",
          "project": "policy-management",
          "verdict": "passed",
          "durationMs": 2140,
          "fileDigest": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
        },
        {
          "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts",
          "title": "List the policies of a customer",
          "project": "policy-management",
          "verdict": "failed",
          "durationMs": 5320,
          "failure": {
            "step": { "number": 3, "title": "Filter the policies by state" },
            "message": "Error: expect(locator).toHaveCount(expected) failed",
            "expected": "2",
            "received": "0"
          }
        }
      ]
    }
  ],
  "total": 132,
  "start": 0,
  "next": "5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44"
}
```

### Paging

- A page holds `limit` executions: 25 when the query does not say, 100 at most.
- The executions are ordered by date, then by identifier for the same date.
- `next` names the last execution of the page. Ask for the page after it with `before=<next>`. A page starts after that execution, whatever was kept since, so no execution is listed twice or skipped. The last page has no `next`.
- `total` is how many executions the query keeps, all pages together. `start` is the rank of the first one of the page among them, from 0. So a page shows executions `start + 1` to `start + items.length` of `total`.

### Filters

| Query | Keeps |
|---|---|
| `outcome=failing` | The executions where a test failed. |
| `outcome=passing` | The executions where none did. |
| `origin=<origin>` | The executions of one origin. |
| `campaign=<id>` | The executions launched for a campaign. |
| `since=<date>` | The executions kept from that date on. An ISO 8601 date, such as `2026-11-20` or `2026-11-20T08:00:00Z`. |

### Fields

| Field | What it says |
|---|---|
| `origin` | Where the execution comes from: `design` for the tests a design session ran, `manual` for tests a person launched, `campaign` for those of a campaign, `schedule` for those a [schedule](schedules.md) launched, which it then names as `scheduleId`. |
| `sessionId` | The session that ran it. Left out once that session is gone, or for an execution no session ran. |
| `campaignId` | The campaign it was launched for. Left out for an execution launched for none. |
| `environment` | The environment its tests ran against. Left out for an execution kept before the instance kept it. |
| `commit` | The commit the test repository was at. Left out for a folder without one. |
| `report` | The report of the runner, relative to the test repository. |
| `results[].verdict` | `passed`, `failed`, `flaky` when the test passed only on a retry, or `skipped`. |
| `results[].durationMs` | How long its attempts took together. |
| `results[].fileDigest` | The SHA-256 of its file when the execution was kept. Left out when the file could not be read. |
| `results[].testDigest` | The SHA-256 of the test itself: its call of `test`, read without its comments or its layout. Left out when its file could not be read, or does not write its titles as plain strings. |
| `results[].committed` | Whether the test was the same in the commit. Left out with `testDigest`, or without a commit. |
| `results[].version` | The [version of the test](tests.md#the-versions-of-a-test) it ran at, from 1. Left out with `testDigest`. |
| `results[].failure` | Where and why a failed test failed, from its last attempt: its first `test.step` that failed, the first line of its error, and what its assertion expected and received when the message says both. Each part is left out when the report does not say it, and the whole for a test kept before the instance kept them. |
| `results[].reading` | What the analyst read of the failure, or why it read nothing, for a failed test once the analysis ended. Left out before that, or for another verdict. |
| `results[].qualifications` | How people [qualified the failure](#qualifying-a-failure), the oldest first. Left out until someone did. |

## One execution

```http
GET /api/executions/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44
```

The answer is the execution as a page shows it, with one more field: `results[].previous`. It is the verdict of the test in the last execution before this one that ran it, against the same environment and in the same project of the runner: `passed`, `failed` or `flaky`. It is left out when no execution ran it before.

A test is compared with its own last run, so an execution of a few files compares as well as one of all of them.

## Qualifying a failure

When a test fails, a person can say what they think caused it.

```http
POST /api/executions/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44/qualifications
content-type: application/json

{ "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts", "title": "List the policies of a customer", "qualification": "probable_regression" }
```

| Field | |
|---|---|
| `path`, `title` | The test. It must have failed in the execution. |
| `qualification` | One of `probable_regression`, `flaky_test`, `missing_data`, `external_dependency` and `intended_change`. |
| `comment` | Optional: why, in 600 characters at most. |

The qualification is added after the earlier ones, which are kept. It takes the place of the reading of the analyst, which stays. The verdict does not change. The answer, `201`, is the execution with the qualification.

## Launching tests

A launch runs tests of the repository as they are, with no agent and no model.

```http
POST /api/launches
content-type: application/json

{ "paths": ["apps/shop/tests/search.spec.ts"], "environment": "local" }
```

| Field | |
|---|---|
| `paths` | The test files, relative to the root of the test repository and inside it; at most 500. Every test of the repository when left out or empty. |
| `environment` | The environment the tests run against. May be left out when the configuration declares only one. |

How it runs:

- The runner of the test repository, at the version its lockfile installs, runs the tests against an environment the configuration declares, after checking that its addresses answer, as the end of a session does.
- A test that fails runs once more (`--retries=1`, whatever the Playwright configuration of the repository says). One that passes then is `flaky`.
- Every test of a file runs, so a file of several tests keeps them all.
- The execution is kept with the origin `manual`, and no session.
- The launch runs in the process of the API, which hosts the sessions, and takes its turn with them: it is refused while a session runs, and a session opened while it runs waits until it has ended.

The answer, `202`, is the launch as it started: `startedAt`, `environment` and `paths`.

### Following a launch

```http
GET /api/launches
```

The answer tells two things:

- `running`: the launch that runs, with its `progress` once the runner has started. That is the `total` of the tests it runs, once the runner has listed them, then each test it `finished` (`path`, `title`, `verdict`), in the order they finished. A reporter the instance gives the runner writes them to `<stateDir>/launches/launch-<date>/progress.jsonl`.
- `last`: the last launch that ended in this process, with `endedAt` and either the identifier of the `execution` it kept, or the `failure` that says why it kept none: the dependencies or the browsers could not be installed, an address of the environment did not answer, the runner wrote no report, or the database refused the execution.

Neither is kept: the API forgets them when it stops, and the execution stays.

The shapes of the bodies are the types `LaunchRequest`, `TestLaunch` and `LaunchState` of `@open-qa-stack/domain/sessions`.

## Problems

| `code` | Status | When |
|---|---|---|
| `invalid_request` | `400` | `limit` is not a number from 1 to 100, `before` is empty, `outcome` is neither `failing` nor `passing`, `origin` is none of the four, `campaign` is empty, or `since` is no ISO 8601 date; for a launch, `paths` is not a list of at most 500 files inside the test repository, or `environment` is not a string. |
| `unknown_execution` | `404` | The execution of the route, or the one `before` names, is not kept by the instance. |
| `qualification_refused` | `422` | The body of a qualification names no test, or none of the five qualifications, or a comment that is empty or over 600 characters; or the execution has no failed test of that path and title. The detail says what to give. |
| `launch_refused` | `409` | Tests cannot be launched now: a session or another launch runs, the instance is stopping, or the environment is not one the configuration declares, or is left out while it declares several. The detail says which, and what to do. |
| `invalid_configuration`, `no_configuration` | `422`, `404` | The configuration in force is not valid, or there is none: see [the configuration](configuration.md#problems). |
| `unavailable` | `503` | The API was started without a test repository: it launches no test. |
