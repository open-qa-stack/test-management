# Running the tests

**English** · [Français](../../fr/contributing/pinned-run.md)

`PinnedRun` runs test files of a test repository with the real Playwright runner, on the machine, at the version of `@playwright/test` the repository locks. It then gives a verdict for each test, read from the JSON of the reporter. No container is needed.

```ts
const outcome = await new PinnedRun({ config, environment: "local", repositoryRoot, tests }).run();
// outcome.result.tests: [{ id, verdict, reason }, …]
```

## The version

The version is the one of `@playwright/test` that `package-lock.json` installs, not the range `package.json` declares. No version of Playwright is written in the harness.

1. The dependencies are installed from the lockfile with `npm ci`.
2. The browsers of that version are installed with `playwright install chromium`.
3. The version then installed must be exactly the locked one.

A run given the `preparation` of another, such as that of the trials, installs nothing again.

## The steps

Each step is a command run without a shell, in the test repository.

Its environment holds `OQAS_ENVIRONMENT`, the base address of each application and the variables of the test accounts, plus only the variables of the process that npm, the runner and the browsers need. No model key or connection string reaches the tests.

1. **Install** the dependencies from the lockfile.
2. **Install the browsers** of the locked version.
3. **Check the version** installed against the locked one.
4. **List** the given files with `playwright test --list --reporter=json`: these are the listed tests.
5. **Check the addresses**: each address of the applications of the environment, interface and APIs, is called as declared. It answers when any HTTP response comes within the time limit, whatever its status.
6. **Run** the given files with `playwright test --reporter=json`. The JSON and what the runner leaves, traces and screenshots, are written to the run folder. See [tests that write data](#tests-that-write-data).
7. **Check again** the declared addresses towards which failed tests met a network error.

When a step fails before the run:

- If the lockfile cannot be read, the dependencies or the browsers cannot be installed, the versions differ, the list fails or the addresses cannot be checked, no test runs, and each given file gets `not_run` with the reason.
- If an address does not answer before the run, no test runs, and each listed test gets `blocked` with the address.

### Tests that write data

The tests tagged `@data-write` run after the others, one at a time, so that no test reads data another one changes meanwhile:

| Pass | Command options | Results folder |
|---|---|---|
| 1. The tests that read, side by side | `--grep-invert=@data-write` | `test-results` |
| 2. The tests that write, one at a time | `--grep=@data-write --workers=1` | `test-results-writes` |

The two reports make one `report.json`, and the progress counts the tests of both passes. A run of only one kind of tests is one pass.

## The base of the test repository

`testRepositoryBase(version)` gives the files the tests need to run:

- a `package.json` with `@playwright/test` at that exact version;
- a `playwright.config.ts`.

The lockfile is made from them with `npm install`.

The configuration declares, for each application of `oqas.json`:

| Project | Tests | Base address |
|---|---|---|
| `<application>` | `<appsDir>/<application>/<testsDir>`, except its folder `api` | See below. |
| `<application>-api` | The tests of that folder `api` | The address of its first API. |
| `<application>-journeys` | The journeys across applications that start in it, in `<journeysDir>/<application>` | The same as `<application>`. |

How it works:

- The runner names a journey from the folder of the applications, as `../<journeysDir>/…`. Its path in the repository is that name made plain.
- What the runner leaves of a run, traces and screenshots of failures, goes to `<stateDir>/test-results`, out of the tracked files.
- The configuration imports only `@playwright/test` and Node.js modules.
- Each project gets its base address from `OQAS_BASE_URL_<APPLICATION>` (see `baseUrlVariable`), set by the run. Otherwise it takes it from `oqas.json`: the interface of the environment `OQAS_ENVIRONMENT`, or its first API for an application without an interface.
- The configuration then sets `OQAS_BASE_URL_<APPLICATION>` to that address when the run did not, so that a journey finds each application it goes through when the tests are run by hand.

## The verdicts

The verdicts are given by `testVerdicts`, a pure function of the domain, from the statuses of the reporter.

- In doubt, a test is `indeterminate`, never `passed`.
- The exit code of the runner is recorded, never read as a verdict.
- These are the verdicts of a run that designs tests, which asks whether each test can be relied on: a test that passed only on a retry is `indeterminate`. The executions of tests launched afterwards, and the campaigns, show what the runner reported instead, where such a test is `flaky`.

| Reporter | Verdict |
|---|---|
| `expected`, with attempts that all passed | `passed` |
| `expected`, without an attempt, or with one that did not pass | `indeterminate` |
| `unexpected` | `failed`, with the first line of its first error |
| `unexpected`, on a network error towards a declared address that the check after the run finds unreachable | `blocked` |
| `unexpected`, on a network error towards a declared address that answers after the run, or that the check could not confirm | `indeterminate` |
| `skipped`, for a reason its `test.skip` or `test.fixme` gives | `skipped`, with the reason |
| `skipped`, without a reason, such as after a failure in a series | `indeterminate` |
| `flaky`, an attempt `interrupted`, or a test marked as expected to fail | `indeterminate` |
| listed, but absent from the JSON | `not_run` |
| any test, when the JSON is missing, empty or unreadable | `indeterminate`, and the output of the runner is kept |

A network error is a connection the browser or Node.js could not make (`net::ERR_CONNECTION_REFUSED`, `ECONNREFUSED`…). An HTTP error answered by the server, or an aborted navigation, is not one.

## The result

The result is written to `<stateDir>/runs/run-<date>.json`. It holds:

- each test with its identifier, verdict and reason;
- the version of Playwright;
- the addresses checked;
- the exit code of the runner;
- the path of the raw JSON in `<stateDir>/runs/run-<date>/`, or of the output of the runner when the JSON could not be read.

Nothing is committed or pushed.

## Trying a test while it is written

`TrialRunner` implements `TestRunner` for the designer: it tries one test file at a time.

- The run is prepared once, at the first trial. The trials run one at a time.
- The file is written at its path for the time of its run, then removed. Its report and its traces stay in its folder of `<stateDir>/trials/`.
- A file already at that path is not overwritten: the trial says so.

A trial gives each test of the file with its verdict. For a test that did not pass, it also gives:

- every error of its last attempt;
- the step that failed;
- the path of its trace, relative to the test repository;
- the snapshot of the page at the failure: the YAML block of the context the runner attaches to the error as `error-context`, when it attached one.

Visual comparisons: the references a visual comparison lacks are made at the first run (`--update-snapshots=missing`). The file then runs again against them, and they are given with the trial, then removed from the folder, to be written with the test. A folder of references already there is left as it is.

## The commands

The commands go through `CommandRunner`, an interface of the domain. `LocalRunner` runs them on the machine, in the test repository, with the environment of the process. The tests of the harness give another one, so that they install and run nothing.
