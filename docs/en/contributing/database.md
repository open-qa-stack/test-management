# The database

**English** · [Français](../../fr/contributing/database.md)

An instance keeps all of its state in one database. The API and the `oqas` command both read and write it, and it is the one place where they meet when they work on the same test repository. Read this page when you change the schema, add a store, or want to know what a column holds and why.

By default there is nothing to set up: the database is a SQLite file in the test repository. To work against PostgreSQL instead, start the development server, build the API and apply the migrations:

```sh
docker compose up --detach   # or: podman compose up --detach
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

## What it keeps, and who reaches it

The database keeps:

- the project, the sessions, their events and the messages sent to them;
- the revisions of the configuration;
- the documents uploaded to the knowledge sources;
- the executions of tests;
- the catalogues of the tests and of the blocks;
- the decisions of the review;
- the campaigns, the schedules and the defects;
- the recordings;
- what a person set of the domains of the knowledge;
- the records the agents called;
- the lessons and the memories of the agents.

Two kinds of process reach it: the API, and the `oqas` command in a terminal. Both say [the operations on sessions](engine.md#the-operations-on-sessions). Each one runs the sessions it opened, and [meets the others in the database](#several-processes-on-one-database).

They go through one package, `@open-qa-stack/store`. It holds the schema, the migrations, the connections, [the commands of the life of a session](#the-life-of-a-session), and [the one assembly of all this](#the-database-of-an-instance-assembled) that every process uses.

## One schema, two databases

Which database runs is a setting, not a mode. The store has one schema, one series of migrations and one set of statements, all written with [Kysely](https://kysely.dev), a typed SQL query builder. The connection URL alone tells which database runs them:

| URL | Database | When |
|---|---|---|
| none | SQLite, in the file `oqas.db` of the state folder of the test repository, `.oqas` unless `oqas.json` names another | The default: nothing to install, nothing to configure. |
| `sqlite:<path>` | SQLite, in the file named | The same, with the file kept elsewhere. `sqlite::memory:` keeps it in memory, for a test. |
| `postgres://…`, `postgresql://…` | A PostgreSQL server | An instance whose database is kept on a server: shared, backed up and watched like the other databases of its host. |

Every process of the instance reads the URL from `OQAS_DATABASE_URL`, a secret read from the environment only. That holds for the API (see [running the API](../api/running.md#configuration)) and for the `oqas` command alike. `instanceDatabaseUrl` resolves it for both: the URL given or, without one, the file in the state folder of the test repository.

**Supported means tested.** Every test of the store and of the API that goes through a database is written once and runs on both, at every commit. The supported versions are the ones the tests run on:

- SQLite: the one inside the better-sqlite3 the workspace pins;
- PostgreSQL 18: the image named in `compose.yaml` at the root of the repository, `postgres:18.7-alpine3.24`.

`openKysely`, in `packages/store/src/database/open-kysely.ts`, is the one place that turns a URL into a database. The rest of the store does not know which database it runs on, with two exceptions: [the migrations](#migrations), which name each type once for both, and `stored-values.ts`, where [what the two keep differently](#how-each-type-is-kept) meets.

### SQLite

The store runs SQLite with the SQLite dialect of Kysely on [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), which holds SQLite itself. So an instance has no database to install.

- **One connection per process.** That connection is lent to one unit of work at a time: a statement alone or a whole transaction. A read waits meanwhile, and never lands in the middle of what another unit writes.
- **Several processes on one file.** The processes of one instance on one machine (a server, commands in terminals) open the same file. One writes at a time:
  - a write that finds another process writing waits for it, up to 5 seconds, instead of failing; a write of the store takes milliseconds;
  - every transaction of the store starts by writing, so that none reads first and then finds, when it writes, that another process wrote meanwhile.

  The file is not for processes on several machines: a file shared over a network does not hold these locks. An instance spread over machines keeps its database on a PostgreSQL server.
- **The file is made when needed**, with its folder. It is kept with a write-ahead log, so whoever reads it (another process, a backup, a shell) never stops a process from writing.
  - While it is open, SQLite keeps two files beside it, `oqas.db-wal` and `oqas.db-shm`. Copy the three together, or copy the file once the instance has stopped.
  - `oqas --init` has git ignore them in a test repository.
- **better-sqlite3 is a native module.** Its package holds the binary of each platform it supports: Linux (with glibc or musl), macOS and Windows, on x64 and arm64. So `pnpm install` downloads nothing more and needs no compiler: `pnpm-workspace.yaml` lists the module under `ignoredBuiltDependencies`, so its build from source does not run. On another platform, move it to `onlyBuiltDependencies` and install again, with what [node-gyp](https://github.com/nodejs/node-gyp#installation) asks for: Python and a C++ compiler.

### PostgreSQL

A development database runs in a container. The only prerequisite is [Docker](https://docs.docker.com/get-started/get-docker/) or [Podman](https://podman.io/docs/installation) with its compose provider. From the root of the repository:

```sh
docker compose up --detach   # or: podman compose up --detach
```

| What | Value |
|---|---|
| Address | `127.0.0.1:5432`, or the port set in `OQAS_DATABASE_PORT` |
| User | `oqas`, without a password |
| URL | `postgres://oqas@127.0.0.1:5432/oqas` |
| Data | the `oqas_database` volume |

It accepts connections from this machine only and is meant for development only. `docker compose down --volumes` removes it with its data.

### Another database later

To support another database later:

1. Add a dialect for Kysely, named in `openKysely` under the scheme of its URL, and teach `DatabaseUrl` to read that URL.
2. The migrations and the statements stay as they are, as long as the database has what they use: transactions, `returning`, `on conflict`.
3. Put what it keeps differently in `stored-values.ts`.
4. Give the tests written for every database a third run: an entry in `packages/store/test/support/database-engine.ts`, and a project in `vitest.config.ts`.

It is supported once those tests pass.

## Migrations

The schema is the type `StoreSchema`, in `packages/store/src/database/schema.ts`. Every statement of the store is checked against it.

The schema changes through the versioned migrations of `packages/store/src/database/migrations`. They are written with the schema builder of Kysely, so each one runs unchanged on both databases. They are applied in the order of their names, each one once. The database records those it applied in the table `kysely_migration`.

### Who applies them

That depends on whom the database belongs to:

- **A SQLite file** belongs to the processes of one instance on one machine. Whichever opens it first applies the pending migrations itself: the API when it starts, before it listens, or the `oqas` command.
- **A PostgreSQL server** may be shared, so changing its schema is an explicit step: before the API or a command starts, and after each upgrade. Until then both refuse to go on, and say so:

```sh
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

The command belongs to the API, which reads the URL from its configuration. What it runs, `runMigrations`, belongs to the store.

- It applies every pending migration, then says how many it applied. Run again, it changes nothing and says the schema is up to date.
- **On PostgreSQL** the series is one transaction: a migration that fails undoes those applied before it in the same run, and two runs at once on the same server apply each migration once.
- **On SQLite** each migration is applied and recorded in turn: one that fails stays pending, with those after it, and its error is raised.
- When the database cannot be reached, the command exits with code `1`, without printing the URL or its password.

### Changing the schema

1. Change the type.
2. Add a migration that brings a database to it, under the next number, in `packages/store/src/database/migrations/index.ts`.

A migration that has been released is never edited: a correction is a new migration. The tests fail on both databases when a migrated database and the type differ: a table or a column that one has and not the other, what a column keeps, or whether it may be empty.

### The migrations so far

| Migration | What it brings |
|---|---|
| `0001_sessions` | The tables of the project, of the sessions, of their events and of the messages sent to them. |
| `0002_session_hosts` | The host of a session, the date of its last beat, and the interruption another process asked for: what [several processes on one database](#several-processes-on-one-database) meet through. The three columns are empty on the sessions that were there before, which read as left by a host that died. |
| `0003_configuration_revisions` | The table of [the revisions of the configuration](#the-revisions-of-the-configuration). An instance that had none synchronises its `oqas.json` into a first revision when a process next starts on it. |
| `0004_knowledge_documents` | The table of [the documents of the knowledge sources](#the-documents-of-the-knowledge-sources), empty until a document is uploaded. |
| `0005_executions` | The tables of [the executions of tests](#the-executions-of-tests) and of their results, empty until a session runs its tests. |
| `0006_execution_failures` | Where each test that failed in an execution failed, and why. The results kept before stay without them. |
| `0007_test_versions` | The table of [the versions of the tests](#the-versions-of-the-tests), and the digest of the test, whether it was committed and its version in each result. The results kept before stay without them. |
| `0008_campaigns` | The tables of [the campaigns](#the-campaigns) and of the tests each one fixed, and the campaign of an execution. The executions kept before belong to none. |
| `0009_session_scopes` | The scope of a session: what of the project it keeps its work to. The sessions asked for before keep the whole project. |
| `0010_campaign_selections` | Leaves the tags of the campaigns: a campaign is made of the tests chosen for it. A campaign still planned keeps no test, and its tests are chosen again. |
| `0011_memories` | The table of [the memories of the agents](#the-memories-of-the-agents). The notes an earlier version kept in `<stateDir>/memory/notes.jsonl` are not brought in: the file is neither read nor removed. |
| `0012_session_purposes` | The purpose of a session: `map` for one that maps the knowledge alone. The sessions asked for before test. |
| `0013_tests` | The table of the tests under their identifier, the UUID of their tag `@oqas-id-…`, with the path of their file and their titles as the repository last told them. |
| `0014_execution_environments` | The environment of an execution. The executions kept before stay without one. |
| `0015_campaign_details` | What a person says of a campaign: what it is for, the version it tests, its days and who answers for it. The campaigns kept before say none. |
| `0016_domain_settings` | The table of what a person set of the domains of the knowledge: the name that replaces the one the cartography gave, and whether the domain is excluded. |
| `0017_test_decisions` | The table of what a person decided of the tests the agents wrote, under the identifier of their tag `@oqas-id-…`: validated or set aside, when, and for one set aside its reason, the test that already covers it and the words of the person. |
| `0018_defects` | The table of the defects a person reported from a test that failed, each under its number: its title, its severity, its description, the test and the execution it comes from, and where it stands (open, fixed or closed) with when it was reported, fixed and closed. |
| `0019_test_corrections` | The session that corrects a test a person asked to correct, beside the decision of the review that keeps it in correction; the words of the person are its note. |
| `0020_lessons` | The table of the lessons the people of the project give the agents: what they must keep in mind, the application it is kept to or none for the whole project, the work it is for (design, discovery or all), whether it applies, when it was written, and for one born of a correction the test it was asked of. On the memories of the agents, whether a person set one aside, which the agents then recall no more. |
| `0021_decision_versions` | The version of each decision of a test to review and of each defect, 1 for those kept before, one more at each transition: a decision made from a version another replaced since is refused. |
| `0022_interactive_sessions` | Whether the person of a session asked to be questioned by its agents, `1`, or not, nothing: the sessions kept before were not. |
| `0023_failure_readings` | What the analyst read of each failure, on `execution_results`. The results kept before stay without one. |
| `0024_failure_qualifications` | How people qualified each failure, on `execution_results`. The results kept before stay without any. |
| `0025_schedules` | The table of [the schedules](#the-schedules), and the schedule that launched an execution. The executions kept before were launched by none. |
| `0026_execution_steps` | The table of how each step of an execution ended. The executions kept before have none until the test repository is read again. |
| `0027_block_catalog` | The table of [the catalogue of the blocks](#the-catalogue-of-the-blocks), in one row, written at the next reading of the test repository. |
| `0028_execution_views` | The table of each test of an execution in steps. The executions kept before have none until the test repository is read again. |
| `0029_test_catalog` | The tables of [the catalogue of the tests](#the-catalogue-of-the-tests) and of the text of their files. |
| `0030_review_catalog` | The table of [the tests the designs wrote](#the-tests-the-designs-wrote) for a person to review, in one row. |
| `0031_block_titles` | The table of the titles the blocks of each identifier were read with. |
| `0032_recordings` | The table of [the navigations recorded](#the-recordings) on a browser of the instance. |
| `0033_session_pauses` | When a person held the agents of a session, which its host reads at each beat. |
| `0034_session_browsers` | The browser of the instance a session was asked from, which its agents read again: the sessions kept before were asked from none. |
| `0035_journey_chains` | The journeys of the catalogue of the blocks. A catalogue kept before has none until the test repository is read again. |
| `0036_session_skips` | The steps a person skipped in a session that goes on, which its host reads at each beat. |
| `0037_data_records` | The records of the applications the agents called an API on: where each stands, the call that last changed it, and the tests that rely on it, kept from a run to the next. |

## The database of an instance, assembled

`InstanceDatabase` is the database of an instance as a process gets it, assembled once for all of them. You give it the URL `instanceDatabaseUrl` resolved and the logger of the process. It opens nothing until a statement needs it, and holds:

| Part | What it is |
|---|---|
| `database` | The connection. |
| `migrations` | The migrations. |
| `status` | Their status. |
| `sessions` | The store of the sessions. |
| `configuration` | The store of the configuration. |
| `documents` | The store of the documents. |
| `executions` | The store of the executions. |
| `blockCatalog`, `testCatalog` | The stores of the catalogues of the blocks and of the tests. |
| `tests` | The store of the tests under their identifier. |
| `reviewCatalog`, `testDecisions` | The stores of the review. |
| `campaigns` | The store of the campaigns. |
| `schedules` | The store of the schedules. |
| `defects` | The store of the defects. |
| `recordings` | The store of the recordings. |
| `domainSettings` | The store of the domains. |
| `dataRecords` | The store of the records the agents called. |
| `lessons` | The store of the lessons. |
| `memory` | The store of the memories of the agents. |

The API provides its parts to its modules; the `oqas` command hands its store to the operations.

`prepare()` is the one rule that brings the schema in order before a process reads anything:

- **On a SQLite file**, it applies the pending migrations.
- **On a server**, it applies none, and raises `PendingMigrationsError` when some are pending: `The database schema is not up to date: 2 migrations are pending. Apply them with the migration command, then start again.`
- **A server that cannot be reached is not refused there.** Its status reports it, and whatever reads the database next raises `DatabaseUnavailableError`. So a server that starts before its database still starts.

Neither the API nor the command depends on the other. Both depend on the store for the database, and on the engine for the operations they hand that store to.

## How each type is kept

A migration names a type once. PostgreSQL has each of them. SQLite keeps the name but gives the column no type of its own: it stores what it is given. It also accepts an empty key unless told otherwise, so a migration says `notNull` of a primary key too.

| What a column keeps | Named in a migration | PostgreSQL | SQLite |
|---|---|---|---|
| A text | `text` | `text` | The text. |
| A whole number | `integer` | `integer` | The integer. |
| A date | `timestamptz(3)` | `timestamp (3) with time zone` | The text of the date in ISO 8601, in UTC, to the millisecond, such as `2026-11-16T08:12:45.120Z`: these texts sort as the dates do. |
| A JSON value | `json` | `json`, which keeps the text as it was written | The JSON text. |
| A boolean | `boolean` | `boolean` | The integer `0` or `1`. |

The store writes a date and a JSON value as the same text to both databases, and reads back what each gives: a `Date` and a parsed value from the client of PostgreSQL, the text from SQLite. Both directions go through `packages/store/src/database/stored-values.ts`, and nowhere else: `instant` (which also refuses a text that is not a date), `storedJson` and `jsonOf`. The one boolean of the schema is filled by the database and never read.

## Tables

This section lists every table and every column, with why it is there. [The sessions](../api/sessions.md#where-sessions-are-kept-and-what-runs-them) tell who writes what.

Two rules hold for every table:

- The columns that keep a date, a JSON value or a boolean are kept [as each database keeps them](#how-each-type-is-kept).
- Nothing filters on what a JSON column holds. It is served as it was written, its fields in the order they were given. That is why, on PostgreSQL, the columns are `json` and not `jsonb`, which would sort the fields.

### The project and the sessions

`project` holds one row at most: a check on its key refuses a second one.

| Column | Type | Why |
|---|---|---|
| `only` | `boolean`, primary key, always true | What holds the table to one row. |
| `name` | `text`, nullable | A project may have no name yet. |
| `applications` | JSON | The applications, each with its `id` and its `name`: served whole, never filtered on. |

`sessions` holds one row per session.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier the store gave the session when it was [asked for](#the-life-of-a-session). Nothing is read in it. |
| `purpose` | `text`, nullable | `map` for a session that maps the knowledge alone, asked by no person: it has no request and starts with no event. Empty for one that tests. |
| `request`, `environment` | `text`, nullable | What the person asked, and where; the environment is left out of a session that names none. |
| `scope` | JSON, nullable | What of the project the session keeps its work to: some applications, domains and levels; empty for the whole project. |
| `interactive` | `integer`, nullable | `1` when the person asked to be questioned by the agents; empty otherwise. |
| `browser` | text, nullable | The identifier of the browser of the instance the session was asked from, which its agents read again as they work; empty for one asked otherwise. |
| `opened_at`, `last_event_at` | date | Dates are served to the millisecond; the sessions are listed by the first, the latest first. |
| `state` | `text` | `queued`, `running`, `completed` or `interrupted`. States are added over time, and a client reads one it does not know: an enumerated type would need a migration for each. |
| `result` | JSON, nullable | Present once the session is completed: served whole, never filtered on. |
| `host` | `text`, nullable | The process that hosts the session, as it names itself: the one that asked for it, then whichever started it or took it over. Empty on a session an earlier version asked for. |
| `host_seen_at` | date, nullable | The last beat of that process on the session, while it goes on. Empty once the host withdrew its beats, when it stopped: an empty beat and an old one both tell a host that is gone. |
| `interruption_requested_at` | date, nullable | When a process that does not run the session asked that it be interrupted; its host reads it at its next beat. |
| `paused_at` | date, nullable | When a person held the agents of the session between two actions, while they are held; its host reads it at its next beat, and an end forgets it. |
| `skipped_steps` | JSON, nullable | The steps a person skipped while the session goes on, such as `["reference"]`; its host reads them at its next beat, and an end or a resumption forgets them. |

No index serves a queue. The process that hosts the waiting sessions starts them in an order it keeps in memory. A host that stays rebuilds that order from this table for the sessions it takes over.

`session_events` holds one row per event.

| Column | Type | Why |
|---|---|---|
| `session_id` | `text`, references `sessions`, removed with its session | The session of the event. |
| `id` | `integer` | The rank of the event in its session, from 1: the identifier a stream resumes after. |
| `at` | date | When it happened. |
| `type` | `text` | Types are added over time; the changes of state of a session are read by it. |
| `payload` | JSON | What the event carries besides its rank, its date and its type. |

The primary key of an event is its session and its rank. A rank is given once, in the transaction that writes the event, which holds the row of its session. So a client that resumes a stream after a rank gets the same events, whatever happened since.

`session_messages` holds one row per message a person sent to a session that was going on.

| Column | Type | Why |
|---|---|---|
| `session_id` | `text`, references `sessions`, removed with its session | The session of the message. |
| `number` | `integer` | The number of the message in its session, from 1: what its receipt and its events repeat. |
| `at` | date | When the person sent it. |
| `text` | `text` | What the person says to the agents. |
| `delivered_to` | `text`, nullable | The agent that received it; empty while the message waits for one. |
| `delivered_at` | date, nullable | When it received it. |

The primary key of a message is its session and its number. A number is given once, in the transaction that takes the message, which holds the row of its session. So two messages sent at the same moment take two numbers that follow each other.

### The configuration and the documents

`configuration_revisions` holds one row per revision of the configuration.

| Column | Type | Why |
|---|---|---|
| `number` | `integer`, primary key | The number of the revision, from 1, given once: the revision in force is the one with the highest. |
| `recorded_at` | date | When it was recorded. |
| `origin` | `text` | `file`, `console` or `command`: where the revision comes from, as [the operations on the configuration](engine.md#the-operations-on-the-configuration) tell. |
| `file_digest` | `text` | The SHA-256 digest of the `oqas.json` the revision was read from or wrote, which tells whether the file changed since. |
| `document` | JSON | The whole configuration, as `oqas.json` holds it: served whole, never filtered on. Like the file, it names the environment variables that hold the secrets, and holds none. |

`knowledge_documents` holds one row per document uploaded to a knowledge source declared `stored`.

| Column | Type | Why |
|---|---|---|
| `source` | `text`, primary key with `name` | The identifier of the knowledge source, as the configuration declares it. |
| `name` | `text` | The file name of the document, unique in its source. |
| `uploaded_at` | date | When it was last uploaded. |
| `bytes` | `integer` | The size of its text in UTF-8, which a listing tells without reading the text. |
| `text` | `text` | The document, whole. |

### The executions of tests

`executions` holds one row per execution of tests, and `execution_results` one row per test of it. `ExecutionStore` keeps an execution in one transaction, with all of its results or none.

It reads them:

- **a page at a time, the latest first**: by date then identifier, a page going on after the last execution of the one before it;
- **narrowed** to those where a test failed or none did, to those of an origin, and to those kept from a date on, with how many the query keeps and the rank of the first of the page among them;
- **one by its identifier**;
- **by file**: what came of the tests of one file in each execution, by the path of its results, each with the version of its test.

| Column of `executions` | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the execution. |
| `origin` | `text` | `design` for the tests a session of design ran, `manual` for tests a person launched, `campaign` for the tests of a campaign, `schedule` for those a schedule launched. |
| `session_id` | `text`, or nothing | The session that ran it; emptied when the session goes, and the execution stays. |
| `campaign_id` | `text`, or nothing | The campaign it was launched for. |
| `schedule_id` | `text`, or nothing | The schedule that launched it; kept once the schedule is removed. |
| `ran_at` | date | When it was kept. |
| `commit_sha` | `text`, or nothing | The commit the test repository was at. |
| `environment` | `text`, or nothing | The environment its tests ran against; nothing for an execution kept before the instance kept it. |
| `report` | `text` | The report of the runner, relative to the test repository. |

| Column of `execution_results` | Type | Why |
|---|---|---|
| `execution_id` | `text`, primary key with `position` | The execution; its results go with it. |
| `position` | `integer` | The rank of the test in the report, from 0, which gives back their order. |
| `path` | `text` | The path of the file of the test, relative to the root of the test repository: with `title`, what names the test from one execution to the next. |
| `title` | `text` | Its titles, those of the `describe` that hold it then its own, as `<describe>… › <title>`. |
| `project` | `text` | The project of the runner it ran in. |
| `verdict` | `text` | `passed`, `failed`, `flaky` or `skipped`. |
| `duration_ms` | `integer` | How long its attempts took together. |
| `file_digest` | `text`, or nothing | The SHA-256 of its file when the execution was kept: with the commit, the version the test ran at. |
| `failed_step`, `failed_step_title` | `integer` and `text`, or nothing | The first `test.step` that failed, numbered from 1, and its title. |
| `error_message` | `text`, or nothing | The first line of the message of its error, without colours. |
| `expected`, `received` | `text`, or nothing | What the failed assertion expected and what it received, when its message says both. |
| `test_digest` | `text`, or nothing | The SHA-256 of the test itself, read as code without its comments or its layout. |
| `committed` | `integer`, or nothing | 1 when the test was the same in the commit, 0 when it was not; empty without a commit. |
| `version` | `integer`, or nothing | The number of the version of the test it ran at. |
| `reading` | `text`, or nothing | What the analyst read of the failure, or why it read nothing, as the JSON of a `ResultReading`; empty before the analysis ended, or for another verdict. |
| `qualifications` | `text`, or nothing | How people qualified the failure, the oldest first, as the JSON of a list of `HumanQualification`; empty until someone did. |

Where a test failed is read from the last attempt of the report. The five failure columns are empty for a test that did not fail, for one whose report says nothing of it, and for one kept before `0006_execution_failures`. The last three are empty for a test without a digest (its file could not be read, or does not write its titles as plain texts), or kept before `0007_test_versions`.

`execution_steps` holds how each step of an execution ended, one row per step title. `ExecutionStore` keeps them with the execution, in the same transaction, and answers, for a set of titles, the latest result of each, by the date of the execution then its identifier. This tells the state of a block without reading a report again.

| Column of `execution_steps` | Type | Why |
|---|---|---|
| `execution_id`, `title` | `text`, primary key | The execution, and the title of a step of it, as the test or the block wrote it; indexed by title. |
| `result` | `text` | `failed` when the step failed in one of the tests of the execution, `passed` otherwise. |

The executions kept before `0026_execution_steps` have no steps, and those kept before `0028_execution_views` no test in steps. `ExecutionStore` lists them, and keeps what their report tells when the test repository is read again.

`execution_views` holds each test of an execution in steps, as its report told it when the execution was kept. A reading of a test reads it here rather than in the report. `ExecutionStore`:

- keeps them with the execution, in the same transaction;
- gives the first test of a file as the latest execution that ran it kept it;
- lists the executions kept without any, which reading the test repository again fills.

| Column of `execution_views` | Type | Why |
|---|---|---|
| `execution_id`, `position` | `text`, `integer`, primary key | The execution, and the rank of the test in its report, from 0. |
| `file` | `text` | The file of the test, relative to the folder of the applications, as the report names it; indexed. |
| `view` | `json` | The test in steps, as the domain reads it (`QaView`), each capture with the file it is in. |

### The catalogue of the blocks

`block_catalog` holds the catalogue of the blocks of the test repository as it was last read from its files, in one row. `BlockCatalogStore` replaces it at each reading, and a request reads it here rather than in the files.

| Column of `block_catalog` | Type | Why |
|---|---|---|
| `id` | `integer`, primary key | `1`: the one row. |
| `items` | `json` | The blocks, as the domain reads them, without their states, which the steps of the executions tell. |
| `anomalies` | `json` | What keeps some functions of the blocks folders apart. |
| `journeys` | `json`, or nothing | The journeys across applications that chain the blocks; empty for a catalogue kept before `0035_journey_chains`. |
| `read_at` | `timestamptz(3)` | When the files were read. |

`block_titles` holds each title the blocks of each identifier were read with, so that the state of a block follows it when the title of its step changes. `BlockCatalogStore` adds the titles of a reading in the same transaction as the catalogue, and never removes one.

| Column of `block_titles` | Type | Why |
|---|---|---|
| `block_id`, `title` | `text`, `text`, primary key | The identifier of a block, the tag `@oqas-id <uuid>` of its documentation comment, and a title it was read with. |

### The records the agents called

`data_records` holds the records of the applications the agents called an API on, from one run to the next. `DataRecordStore` gives them all to a run as its design starts. Once the run is over, it keeps those the run saw, each in place of the row with the same application, collection and identifier.

| Column of `data_records` | Type | Why |
|---|---|---|
| `application`, `collection`, `identifier` | `text`, `text`, `text`, primary key | The application whose API holds the record, what holds it, such as `customers`, and its identifier, as a path names it. |
| `state` | `text` | `native`, `created`, `changed` or `removed`: where the record stands, as the harness last saw it. |
| `changed_by` | `text`, or nothing | The call that last created, changed or removed it, such as `PATCH /customers/c1`; nothing for a record only read. |
| `users` | `json` | The tests whose scenario relies on it, each by the identifier and the title of its scenario. |
| `seen_at` | `timestamptz(3)` | When the harness last saw it. |

### The catalogue of the tests

`test_catalog` holds the tests of the test repository as they were last read from their files, in one row. `test_sources` holds the text of each file they were read from. `TestCatalogStore` replaces both in one transaction at each reading, and a request reads them here rather than in the files.

| Column of `test_catalog` | Type | Why |
|---|---|---|
| `id` | `integer`, primary key | `1`: the one row. |
| `items` | `json` | The tests, as the console lists them (`RepositoryTest`). |
| `anomalies` | `json` | What keeps some files from being listed as they are. |
| `read_at` | `timestamptz(3)` | When the files were read. |

| Column of `test_sources` | Type | Why |
|---|---|---|
| `path` | `text`, primary key | The path of the file, relative to the root of the test repository. |
| `content` | `text` | Its text, as it was read. |

### The tests the designs wrote

`review_catalog` holds the tests the designs wrote for a person to review, as they were last read from the test repository, in one row. `ReviewCatalogStore` replaces it at each reading, and the review queue reads it here rather than in the designs and their branches.

| Column of `review_catalog` | Type | Why |
|---|---|---|
| `id` | `integer`, primary key | `1`: the one row. |
| `items` | `json` | The tests, each with what the review shows of it and its files (`DesignedProposal`), the latest design of each identifier, in the order of the designs. |
| `read_at` | `timestamptz(3)` | When the repository was read. |

### The versions of the tests

`test_versions` holds one row per version of a test.

In the transaction that keeps an execution, each result with a test digest is compared with the latest version of the test:

- **the same digest** keeps that version; it takes the commit of the execution when the test was the same in it and the version had none;
- **another digest** makes a new version, numbered after it.

`ExecutionStore` reads the versions of the tests of one file, the latest first, then by their titles, each with how many executions ran it.

| Column of `test_versions` | Type | Why |
|---|---|---|
| `path`, `title` | `text`, primary key with `number` | The test, named as in `execution_results`. |
| `number` | `integer` | Its number among the versions of the test, from 1. |
| `digest` | `text` | The SHA-256 of the test at this version. |
| `commit_sha` | `text`, or nothing | The commit the test repository was at when an execution first ran this version committed. |
| `since` | date | When an execution first ran it. |

### The campaigns

`campaigns` holds one row per campaign. `campaign_tests` holds the tests chosen for it, which change while it is planned and are fixed once it is ready.

What came of a test in a campaign is not kept: it is read from the executions of the campaign, the latest that ran its file.

| Column of `campaigns` | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the campaign. |
| `name` | `text` | What a person calls it. |
| `environment` | `text` | The environment its tests run against. |
| `status` | `text` | `planned`, `ready`, `in_progress` or `closed`. |
| `created_at` | date | When it was planned. |
| `ready_at`, `closed_at` | date, or nothing | When its tests were fixed, and when it was closed. |
| `objective`, `target_version`, `starts_on`, `ends_on`, `owner` | `text`, or nothing | What a person says of it when it is planned: what it is for, the version it tests, its first and last days, and who answers for it. |

| Column of `campaign_tests` | Type | Why |
|---|---|---|
| `campaign_id`, `path`, `title` | `text`, primary key | The campaign, which its tests go with, and a test chosen for it, named as in `execution_results`. |

### The tests under their identifier

`tests` holds one row per test the instance knows by its identifier (the UUID of its tag `@oqas-id-…`), with where it is as the test repository last told it.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the test. |
| `path`, `title` | `text` | The path of its file and its titles, named as in `execution_results`. |

### The decisions of the review

`test_decisions` holds what a person decided of each test the agents wrote, under its identifier.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the test, the UUID of its tag `@oqas-id-…`. |
| `status` | `text` | `validated`, `set_aside`, or `in_correction` while the session that wrote it corrects it. |
| `decided_at` | `text` | When it was decided, as an ISO 8601 date. |
| `reason` | `text`, or nothing | Why a test was set aside: `covered`, `out_of_scope`, `wrong_oracle` or `wrong_level`. |
| `covered_by` | `text`, or nothing | The path of the test that covers one set aside as `covered`. |
| `note` | `text`, or nothing | The words of the person: the note of a test set aside, or the instruction of a correction. |
| `session` | `text`, or nothing | The session that corrects a test in correction. |
| `version` | `integer` | 1 once a first decision is kept, one more at each after: a decision made from a version another replaced since is refused. |

### The defects

`defects` holds one row per defect a person reported from a test that failed.

| Column | Type | Why |
|---|---|---|
| `number` | `integer`, primary key | Its number, the one after the highest, which its reference `D-<number>` repeats. |
| `title`, `description` | `text` | What the person says of it. |
| `severity` | `text` | `S1` to `S4`. |
| `test_path`, `test_title` | `text` | The test it comes from. |
| `execution` | `text`, or nothing | The execution it failed in, when the person named one. |
| `status` | `text` | `open`, `fixed` or `closed`. |
| `opened_at` | `text` | When it was reported, as an ISO 8601 date. |
| `fixed_at`, `closed_at` | `text`, or nothing | When it was fixed and when it was closed. |
| `version` | `integer` | 1 once reported, one more at each move: a move made from a version another replaced since is refused. |

### The schedules

`schedules` holds one row per schedule. The executions a schedule launched name it in `schedule_id`.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the schedule. |
| `name` | `text` | What a person calls it. |
| `time` | `text` | The time of the day it launches at, `HH:MM`. |
| `day` | `text`, or nothing | The day of the week it launches on; empty for every day. |
| `campaign_id` | `text`, or nothing | The campaign whose tests it launches; empty for one that launches files of tests. |
| `environment` | `text`, or nothing | The environment of files of tests; empty for one of a campaign, or that takes the only one declared. |
| `paths` | `json` | The files of tests it launches; empty for every test. |
| `active` | `integer` | `1` while it is active, `0` while it is paused. |
| `created_at` | date | When it was made. |
| `last_at` | date, or nothing | Its latest occurrence; empty until one came. |
| `last_refusal` | `text`, or nothing | What refused the launch of its latest occurrence, when something did. |

### The domains of the knowledge

`domain_settings` holds what a person set of a domain of the knowledge, under its identifier, apart from the knowledge base.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the domain, as the cartography wrote it. |
| `label` | `text`, or nothing | The name that replaces the one the cartography gave; empty to keep that one. |
| `excluded` | `integer` | `1` when the domain is excluded, `0` otherwise. |

### The recordings

`recordings` holds one row per navigation a person recorded on a browser of the instance, kept once the recording stops. Its Playwright trace stays a file beside the test repository, as [the browsers](../api/browsers.md#recordings) tell.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the recording, a UUID, which names its trace too. |
| `application`, `environment` | `text` | The application and the environment of the browser it was recorded on. |
| `started_at`, `stopped_at` | date | When it started and when it stopped: the list sorts on the first. |
| `steps` | JSON | Its steps, each with the code a test writes for it: served whole, never filtered on. |
| `step_count` | `integer` | How many steps it kept, which the list tells without reading the steps. |

### The memories of the agents

`memories` holds one row per memory an agent kept for the agents that come after it, filed under a domain and a kind. [The memories of the agents](#the-memories-of-the-agents-1), further down, say how the store handles them.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the memory, a UUID given when it is written, by which it is corrected. |
| `domain` | `text` | The identifier of the domain of the knowledge it is about, or `general`. |
| `kind` | `text` | `business_rule`, `pitfall`, `test_data`, `locator`, `navigation` or `vocabulary`: a text, so that a kind is added without a migration. |
| `text` | `text` | What the agent learned. |
| `tags` | JSON | The words that file it, in lower case: served whole, never filtered on. |
| `source` | `text`, nullable | The knowledge source or the application it is about, when there is one. |
| `written_role`, `written_task`, `written_at` | `text`, `text`, date | Who wrote it (the role of the agent and its task) and when. |
| `revised_role`, `revised_task`, `revised_at` | `text`, `text`, date, all three nullable | Who corrected it last, and when; empty until it is. |
| `disabled` | `integer` | `1` when a person set the memory aside, which the agents then recall no more; `0` otherwise. |

`memories_domain_kind` indexes the domain and the kind, which every search filters on.

### The lessons

`lessons` holds one row per lesson the people of the project give the agents.

| Column | Type | Why |
|---|---|---|
| `id` | `text`, primary key | The identifier of the lesson. |
| `kind` | `text` | `instruction`, `correction` or `refusal`: where it comes from. |
| `text` | `text` | What the agents must keep in mind. |
| `application` | `text`, or nothing | The application it is kept to; empty for the whole project. |
| `target` | `text` | The work it is for: `design`, `discovery` or `all`. |
| `active` | `integer` | `1` while it applies, `0` otherwise. |
| `written_at` | `text` | When it was written, as an ISO 8601 date. |
| `test` | `text`, or nothing | For a correction or a refusal, the identifier of the test it was asked or set aside of. |

## The life of a session

`SessionStore` is the one place that writes the sessions. It implements `SessionStorePort`, the port `@open-qa-stack/domain` declares for what keeps the sessions; [the operations on sessions](engine.md#the-operations-on-sessions) are written against that port.

It reads the project, the sessions, a session, its events after a rank, and its pending messages. Besides that, it has one command for each step of the life of a session. Each command is one transaction: it happens whole or not at all.

For example, a person opens a session through the API: the API sends `ask`, then `start` when its turn comes; the run sends `append` as it works, and `complete` at the end.

### The commands

| Command | Sent by | What it does |
|---|---|---|
| `ask(opening, host)` | A person who opens a session, through the process that will host it | Inserts a session, `queued`, under a new identifier, with what the person asked as its first event, a `user_message`, and its host with a first beat. Answers the session. |
| `start(id, host)` | The host, when the turn of the session comes | The session becomes `running`, and a `state_changed` tells it; whoever starts it is its host from then on. Answers the session. |
| `append(id, events)` | The run of the session | Appends the events the run tells, at the ranks that follow the last event of the session, and dates the session by the last of them. |
| `say(id, text)` | A person who speaks to a session | Takes a message of the person: a row of `session_messages` under the number that follows the last, and a `user_message` with that number. Answers the number. |
| `resume(id, text, host)` | A person who says more to a session that ended, through the process that will host it | The session becomes `queued` again for a new turn: a `user_message` without a number tells what the person asks of it, then a `state_changed` the change. The session no longer holds the result of the turn before, which the completion of that turn told, and forgets an interruption asked while it ran. The process that resumes it is its host, with a first beat. Answers the session. |
| `deliver(id, number, agent)` | The run of the session | Marks a pending message as received by an agent, which a `message_delivered` tells. `pendingMessages(id)` reads those still to deliver, in the order of their numbers. |
| `complete(id, result)` | The run of the session | Ends the session with its result: it becomes `completed`, and a `state_changed` tells it with that result. |
| `interrupt(id)` | The host of a session, which stops it | Ends the session without a result: it becomes `interrupted`, and a `state_changed` tells it. |
| `requestInterruption(id, silentForMs)` | A process that does not run the session | Interrupts at once a session that waits, and one whose host is silent. For one that runs under a host that beats, keeps the date of the request on the session: `interruptionRequests(host)` gives a host the sessions it is asked to interrupt. |
| `pause(id, paused)` | A person, through any process | Holds the agents of a session that goes on between two actions, or lets them go on: a session that waits starts held, and an end forgets it. `pausedSessions(host)` gives a host the sessions whose agents it holds. Answers the session, `paused` while they are held. |
| `skip(id, step)` | A person, through any process | Skips a step of a session that goes on, among those a person may skip: a session that waits starts without it, and an end or a resumption forgets it. `skipRequests(host)` gives a host the steps skipped in the sessions it runs. Answers the session, the step among `skipped`. |
| `beat(host)` | A host, at each of its beats | Dates the last beat of the host on each session it hosts that goes on. |
| `release(host)` | A host that stops | Empties the beat of the host on the sessions it still hosts: they read as left at once. |
| `takeOver(host, silentForMs)` | A host that stays | Gives it the `queued` sessions whose host is silent, with a first beat. Answers their identifiers, in the order they were asked for. |
| `abandonSilent(silentForMs)` | A host, when it starts and at each of its beats | Interrupts every `running` session whose host is silent, each with its `state_changed`. Answers their identifiers. A session whose host beats is left to it, and one that waits is left to wait. |

### Which states each command is for

Which states a command is for, and the state it leaves the session in, are stated once, without a database, in `SESSION_LIFE` of `@open-qa-stack/domain`:

| Command | For a session that is | Leaves it |
|---|---|---|
| `start` | `queued` | `running` |
| `append`, `deliver` | `running` | as it was |
| `complete` | `running` | `completed` |
| `say` | `queued` or `running` | as it was |
| `resume` | `completed` or `interrupted` | `queued` |
| `interrupt` | `queued` or `running` | `interrupted` |
| `beat`, the rule of `beat` and `release` | `queued` or `running` | as it was |
| `takeOver` | `queued` | as it was |
| `abandon`, the rule of `abandonSilent` | `running` | `interrupted` |

`ask` opens a session `queued`, and nothing but `resume` leaves `completed` or `interrupted`.

The store reads its decisions from that table and holds them with its statements: the state a session is asked in, the state `start` sets, the states `beat`, `takeOver` and `abandonSilent` select and the one the last sets, and the refusal of a command. `requestInterruption` is an interruption asked from elsewhere, judged as `interrupt` is: the store carries it out itself, or leaves it to the host.

### Refusals

A command that names a session is refused, and writes nothing, with one of the errors of `@open-qa-stack/domain`:

| Error | When |
|---|---|
| `UnknownSessionError` | The identifier names no session. |
| `SessionEndedError` | The session is `completed` or `interrupted`, and the command is not `resume`. |
| `SessionStateError` | The session goes on in a state the command is not for: it still waits and is told an event, a delivery or its result, it runs and is started again, or it is resumed while it goes on. |
| `MessageNotPendingError` | `deliver` names a message the session does not hold, or that an agent already received: a message is delivered once. |

A run whose session was ended under it learns so from the next thing it writes, and stops.

### When two commands meet

Two commands can reach a session at the same moment: a message from a person while the run appends events, for one. The store guarantees this:

- **A rank and a number are given once, without a gap.** Every command on a session starts by writing to the row of the session the state it already has, which it reads back. From then on the database holds the row for the transaction, so two commands on the same session run one after the other. The second reads the last rank, and the last number, once the first has committed. The statement is the same on both databases; on SQLite, where one process writes at a time, it is what takes the turn to write from the first statement on.
- **A command is judged on the state it finds when it writes.** The state it reads back is one no other command can change before it ends.
- **A session is started once, and resumed once from an end.** Of two commands that start the same session, or that resume it from the same end, one is refused.
- **A session and the event that tells its state change together.** A session that reads as ended always holds the `state_changed` that ends its streams.

### Identifiers, dates and notifications

The identifier `ask` gives is `session-`, the date to the millisecond, and eight random hexadecimal characters, such as `session-2026-11-16T08-12-45-120Z-9f3a1c2b`. Identifiers sort in the order the sessions were asked for, and two sessions asked for in the same millisecond differ. A client reads nothing in it.

What the store dates (a session it opens, the events it tells itself, a message, a delivery) it dates by the clock of the process that runs the command. The events a run appends bear the dates the run gave them.

The store notifies no one, and nothing listens to the database. The process that writes an event wakes the streams open on the session [in its own memory](engine.md#how-an-event-travels). A process that follows a session another one runs reads the database again, twice a second.

## The revisions of the configuration

`ConfigurationStore` is the one place that writes the revisions. It implements `ConfigurationStorePort` of `@open-qa-stack/domain`:

| Method | What it does |
|---|---|
| `inForce()` | Reads the revision in force. |
| `revisions()` | Lists the revisions without their documents, the latest first. |
| `record(entry, basedOn)` | The one command: records a revision on top of the one it was made from. |

- **A revision is made from the revision in force.** One made from another revision (replaced since, or that does not exist) is refused with `StaleRevisionError`, which names the revision in force, and nothing is kept.
- **Of two revisions made from the same one at the same moment, one is kept.** The transaction writes first: it inserts the row of the next number, which the other already holds or waits for. The statement is the same on both databases.

## The documents of the knowledge sources

`DocumentStore` is the one place that writes the documents. It implements `DocumentStorePort` of `@open-qa-stack/domain`:

| Method | What it does |
|---|---|
| `list(source)` | Lists the documents of a source, without their texts. |
| `documents(source)` | Reads them with their texts. |
| `read(source, name)` | Reads one of them. |
| `put(source, entries)` | Keeps an upload. |
| `remove(source, name)` | Removes a document. |

- **An upload is kept whole or not at all**, in one transaction: a document with a name the source already holds replaces it, and is dated anew.
- **The documents of a source are listed by their names**, code unit by code unit, the same on both databases whatever their collation.
- **The store applies no rule of an upload.** Which sources take documents, and which names, formats and sizes, is for [the operations on documents](engine.md#the-operations-on-documents) to tell, before anything is kept.

## The memories of the agents

`MemoryStore` is the one place that writes the memories of the agents. It implements `MemoryStorePort` of `@open-qa-stack/domain`:

| Method | What it does |
|---|---|
| `list(filter)` | Lists the memories that equal every filter it is given (a domain, a kind, a source, or several of them), in the order they were written. |
| `add(memory)` | Keeps a memory just written. |
| `revise(id, content, revised)` | Corrects what a memory says, and tells whether a memory of that identifier was kept. |

- **A memory is one row of `memories`, under an identifier that never changes**: its domain, its kind, its text, its tags as JSON, its source, who wrote it (the role and the task of the agent, and the date), and who corrected it last, in three columns empty until it is.
- **A correction changes what the memory says, nothing else**: its text, its tags and its source are replaced; its identifier, its domain, its kind and who wrote it stay.
- **The filters are exact**, on the index `memories_domain_kind`: a domain is matched as it is written, case included.
- **Two memories written in the same millisecond are listed in the order of their identifiers**, code unit by code unit, the same on both databases.
- **The store ranks nothing.** [The tools of the agents](../agents/cartographer.md#memory) rank what it lists, by the rule of `rankMemories` in `@open-qa-stack/domain`.

## Several processes on one database

The processes of an instance share nothing but the database: the registry of the running executions is in the memory of each. So the database is where they meet, through three columns of `sessions` and the commands above. [The engine](engine.md#several-processes-on-one-store) says what each process does with them. Here is what the store guarantees:

- **A session has one host**, written when it is asked for and when it is started. Only `takeOver` gives a waiting session to another process, and only when its host is silent.
- **A host is silent** when its beat on the session is empty, or older than the time the asking command is given: 15 seconds, by the pace of the engine, by the clock of the process that asks. A beat exactly that old is still a beat. The processes of an instance are expected to run on clocks that agree to well within that time.
- **`abandonSilent` and `takeOver` never touch the session of a host that beats**, whoever sends them and however often. A process that starts beside another interrupts nothing of it.
- **An interruption asked from elsewhere is never lost and never abrupt.** It interrupts at once what nobody runs, and waits on the session for the host of what somebody runs.
- **A process that only reads or posts writes no beat.** `sessions`, `session`, `eventsAfter`, `say` and `requestInterruption` are all it sends.

A session left `running` by a host that died stays so until a process sends `abandonSilent` or `requestInterruption`. Nothing in the database ends it by itself.

## Tests

The tests of data access run against real databases; no test double replaces SQL.

The tests that hold for every database are written once, in `packages/store/test/each-database`, and run once on each. `OQAS_TEST_DATABASE` tells them the database of the run. Each test file creates databases of its own (a SQLite file in a folder of its own, or a database on the PostgreSQL test server) and removes them, so files running at the same time never see each other's data.

| Run | Command | What it needs |
|---|---|---|
| The store on SQLite, with the tests that need no database and the one of two processes on one file | `pnpm exec vitest run --project store` | Nothing: it takes a second, and is the loop to develop in. |
| The store on PostgreSQL, with the tests of what only a server does: a pool, a server out of reach, two processes that migrate at once | `pnpm exec vitest run --project store-postgres` | A container engine. |
| The API, on both | `pnpm --filter @open-qa-stack/api test` | A container engine. |
| Everything | `pnpm test`, and `pnpm check` | A container engine. |

A run on PostgreSQL starts a disposable server for itself, in a container of the image above, and removes it afterwards.

- It uses the container engine named in `OQAS_CONTAINER_ENGINE`, or else the first of `podman` and `docker` found on the path.
- Every container the tests start carries the label `oqas-test=1`.
- The containers of a run are removed when it ends, also when it is interrupted with `SIGINT` or `SIGTERM`.

To run these tests against a server that is already running, such as the development database, give its URL, as a user allowed to create databases:

```sh
OQAS_TEST_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm exec vitest run --project store-postgres
OQAS_TEST_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api test
```

What the tests of the two packages share lives in `packages/store/test/support`, which the store exports as `@open-qa-stack/store/testing`:

- the two databases as the tests see them;
- the disposable server, and what starts it once for a run;
- a database with the schema of the instance and its store.
