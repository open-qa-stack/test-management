# Running the API

**English** · [Français](../../fr/api/running.md)

`@open-qa-stack/api` is the back end of an instance: the process that stays up, serves the sessions under `/api`, and runs them. You start it once, point it at a test repository, and the console and the `oqas` command both work through it.

```sh
pnpm --filter @open-qa-stack/api build
OQAS_PORT=8080 OQAS_REPOSITORY=/srv/tests pnpm --filter @open-qa-stack/api start
```

That is all it needs. Behind those two lines:

- It is a NestJS application on the Fastify adapter.
- It keeps its state in one database, described in [the database](../contributing/database.md): a SQLite file in its test repository unless you give it another.
- It needs nothing installed beside it: no database server, identity provider, secret manager or cache. SQLite comes with the dependencies, as [a native module whose binaries are in its package](../contributing/database.md#sqlite).
- It serves the sessions under `/api`, and [the console](#the-console) beside them when you give it one.
- It runs the sessions it is asked for with [the engine](../contributing/engine.md), one at a time, in the test repository you give it.
- [The `oqas` command](../use/command.md), run on the same test repository, reaches the same database. The API serves the sessions a terminal opened, and a terminal reads, follows, speaks to and interrupts the sessions the API runs.

To keep the database on a PostgreSQL server instead, give its URL, and apply its migrations before the API starts:

```sh
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
OQAS_PORT=8080 OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas OQAS_REPOSITORY=/srv/tests \
  pnpm --filter @open-qa-stack/api start
```

## Configuration

The API reads its configuration once, at startup, from environment variables only. Nothing else is read later.

| Variable | Type | Required | Secret | Default | Example | What it sets |
|---|---|---|---|---|---|---|
| `OQAS_HOST` | a text that is not empty | no | no | `0.0.0.0` | `127.0.0.1` | The address the API listens on. |
| `OQAS_PORT` | an integer from 1 to 65535 | yes | no | | `8080` | The TCP port the API listens on. |
| `OQAS_DATABASE_URL` | a database URL: postgres:// or postgresql:// with a host name for a PostgreSQL server, or sqlite: followed by the path of a file | no | yes | | `postgres://oqas:change-me@127.0.0.1:5432/oqas` | The connection URL of the database of the instance, to keep it elsewhere than in the test repository. Without it, the database is a SQLite file in the state folder of the test repository. |
| `OQAS_REPOSITORY` | the absolute path of a folder | no | no | | `/srv/tests` | The test repository the sessions run in. Without it, the API serves the sessions it holds and opens none. |
| `OQAS_CONSOLE` | the absolute path of a folder that holds index.html | no | no | | `/srv/console` | The built console, which the API then serves on its own address, beside its routes. Without it, the API serves its routes alone. |

**One of `OQAS_DATABASE_URL` and `OQAS_REPOSITORY` must be set.** With neither, the API refuses to start, in a message that names both.

### Where the database is

- **Without `OQAS_DATABASE_URL`**, the database is a SQLite file, `oqas.db`, in the state folder of the test repository: `.oqas`, unless `oqas.json` names another under `repository.stateDir`. The API makes the folder and the file when they are missing, so there is nothing to install and nothing to prepare. `oqas --init` has git ignore the file.
- **With `OQAS_DATABASE_URL`**, the database is the one the URL names: a PostgreSQL server, `postgres://…`, or a SQLite file kept elsewhere, `sqlite:<path>`. Everything the API does is the same on both; [the database](../contributing/database.md#one-schema-two-databases) says what each is for.

### The test repository and the console

- `OQAS_REPOSITORY` names the test repository the sessions run in, on the machine of the API. Without it, the API still starts and serves the project and the sessions its database holds. It refuses to open a session with `503` and the code [`unavailable`](sessions.md#problems), in a detail that says what to set.
- `OQAS_CONSOLE` names the folder of [the built console](#the-console), which the API then serves on its own address.

### The variables of the runs

[The configuration of the test repository](../use/configuration.md) names other variables: the key of the model, the test accounts, a connection string. Each run reads them from the same environment, as the command line does, so set them for the API as you would for `oqas`.

The programs a run starts (npm, the tests) get the variables they need and no other. The URL of the database does not reach them.

### When a value is wrong

A missing required variable or an invalid value stops the startup before anything listens. The process exits with code `1` and writes one line per variable at fault to the error output. Each line names the variable and the rule it breaks, never its value:

```text
The configuration is invalid:
- OQAS_PORT must be an integer from 1 to 65535.
```

A variable marked secret never appears in a log, an error message or a response, neither whole nor in part. For example, an error of connection to the database is reported without the URL and without its password.

## Startup

Before it listens, the API brings its database in order. What it does depends on whom the database belongs to.

**A SQLite file** belongs to the instance alone, so there is no one to warn before its schema changes:

- The API opens the file (making it when it is missing), applies the migrations it has not applied yet, then starts.
- When the file cannot be opened (its folder cannot be made, or the process may not write there), the API does not start. The process exits with code `1` and writes why to the error output, with the path of the file.

**A PostgreSQL server** may be shared, and may come back after being away:

| The database | What the API does |
|---|---|
| answers and has applied every migration | Starts. |
| answers, but migrations are pending | Does not start. The process exits with code `1` and writes to the error output how many migrations are pending, and that [the migration command](../contributing/database.md#migrations) applies them. |
| cannot be reached | Starts all the same, logs a warning, and reports itself not ready until the database answers. Until then, its routes of the project and of the sessions answer `503` with the code [`unavailable`](sessions.md#problems). Once the database answers, they serve it, without restarting the API. |

### Taking over left sessions

Once its database answers, and before it runs anything, the API:

1. saves the project of its test repository;
2. interrupts the sessions that a dead process left `running` (a process killed in the middle of one), and logs them;
3. takes over the sessions such a process left waiting, and starts them in the order they were asked for.

When the database did not answer at startup, this happens when a session is next opened.

A process counts as dead when it stopped, or when it has not beaten on its sessions for 15 seconds. Every process that runs sessions [beats on them in the database](../contributing/engine.md#several-processes-on-one-store), every second. The sessions of a process that beats are left to it. For example, an API that starts while a terminal runs `oqas --brief` on the same database interrupts nothing, serves that session, and takes it over in no case.

An API that is killed and started again within those 15 seconds finds its former sessions not silent yet. It sees to them at the following beat, not at startup.

### Migrations that arrive late

On a server, pending migrations are checked before the API listens, and by the readiness route; the other routes do not check them. So a database that cannot be reached at startup, and comes back later with migrations pending, makes the readiness route answer `migrations_pending`, while the other routes keep serving on that schema. Route requests to an instance only once it reports itself ready, and apply the migrations to make it ready.

## Health

`GET /api/health` answers as long as the process serves requests, without authentication:

```http
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8

{"status":"ok"}
```

| Field | Value |
|---|---|
| `status` | Always `ok`: the process answered. |

The route reveals neither the configuration, nor the versions of the dependencies, nor anything about the host.

## Readiness

`GET /api/health/ready` tells whether the instance can serve, without authentication. It answers `200` when the database answers and has applied every migration, and `503` otherwise. The process keeps answering in both cases.

```http
HTTP/1.1 503 Service Unavailable
content-type: application/json; charset=utf-8

{"status":"not_ready","checks":{"database":"unreachable"}}
```

| Field | Value |
|---|---|
| `status` | `ready` or `not_ready`. |
| `checks.database` | `up`: the database answers and its schema is up to date. `unreachable`: no connection can be opened. `migrations_pending`: the database answers, but has not applied every migration. |

Each change of the state of the database is logged once, from the check at startup on, as a warning when the instance is not ready.

A PostgreSQL server that drops a connection, idle or during a statement, is logged as a warning too. The statement it ended is answered `503 unavailable`, as when no connection can be opened, and the process goes on.

With a SQLite file, the route says little more than the health route. The API does not start without its file nor with a migration pending, and holds the file open from then on, so an instance that started answers `ready` as long as its process runs. The route is kept so that whatever watches an instance asks the same question, whichever database it has.

## Errors

Every answer that is not a success is a problem, as RFC 9457 describes one, served as `application/problem+json`. That includes a route that does not exist, a body the API cannot read, and a failure of the API.

- The readiness route alone answers `503` with the body above.
- A failure of the API is answered `500` without its message, which is logged.

The body and its codes are described in [the problems](sessions.md#problems).

## The console

Give the API the folder of a built console in `OQAS_CONSOLE` (`apps/web/dist`, once `pnpm --filter @open-qa-stack/web build` ran) and it serves the console on the same address as its routes. The console then reaches its instance on its own origin, with no proxy between them.

The API serves its routes under `/api`, and nothing else there: a path under `/api` that is no route is answered with a problem, never with a page. Everywhere else, it serves the console:

- **A path that names a file of the build** is answered with that file, under the media type of its extension, with an `ETag` a browser asks again with. The files under `assets/`, which bear a hash of their content in their name, are kept for a year, `immutable`. Any other file, `index.html` first, is `no-cache`, so a new build is seen at the next visit.
- **A path that names no file and does not look like one** (a route of the console) is answered with `index.html`. A path that looks like a file, with an extension, is a route that does not exist.
- **Nothing outside the folder**, and no file whose name starts with a dot, is ever served.

The folder is served by [`@fastify/static`](https://github.com/fastify/fastify-static), which lists its files when the API starts: a console built again is served once the API is started again.

Without `OQAS_CONSOLE`, the API serves its routes alone. A reverse proxy that serves the console from elsewhere then sends what is under `/api` to the API as it is, without rewriting the path.

[`oqas --ui`](../use/command.md#the-console) starts this same application in the process of the command, on this machine.

> **The API asks nobody who they are.** Whoever reaches its address reads the sessions, opens one and stops one. Keep it on a network you trust, or behind something that authenticates for it.

## Starting the API from a program

The package has one entry, `startApi`, which its own program and the `oqas` command both call:

```ts
import { startApi } from "@open-qa-stack/api";

const api = await startApi({ host: "127.0.0.1", port: 0, database, repository, console, runs: { env } });
console.log(api.url);
await api.close();
```

`startApi` takes everything the API is started with as settings, and reads nothing else, not even the environment of the process. The program of the package gives it what it read from its variables; a command gives it what it read from its arguments.

| Setting | What it does |
|---|---|
| `port` | `0` listens on any free port, which `url` tells. |
| `signals` | The signals that close the API and end the process. Without it, whoever started the API closes it. |
| `logger` | Where it logs. |
| `runs` | What the runs of its sessions work with: the environment the configuration of the test repository reads its secrets from first. |

## Sessions

The routes of the project and of the sessions, and the stream of their events, are described in [the sessions](sessions.md).

The API hosts [the operations on sessions](../contributing/engine.md#the-operations-on-sessions) of the engine. It keeps the sessions in the database, and runs those opened through it itself, one at a time, by calling the engine in its own process. There is no other process to start.

What another process of the instance asks of a session the API runs (a message or an interruption, sent by `oqas say` and `oqas stop`) waits in the database. The API reads it at its next beat, within a second.

The API holds no connection besides those to its database: the pool of a server, or the one of a file. The streams of the sessions it runs are woken in memory, as it writes their events. The stream of a session another process runs reads the database again twice a second.

**Behind a proxy:** the stream of events is long-lived, so a proxy in front of the API must not buffer `text/event-stream` answers. The stream carries a comment every 15 seconds, so an idle timeout of the proxy above that is enough.

What the API logs of the sessions, under `Sessions`:

- a session that starts, and one that is over;
- a session whose run failed;
- a write to the database that waits, then goes through again;
- the sessions it found left running;
- a database that does not answer its beat, then answers again.

## Stopping

On `SIGTERM` or `SIGINT`, the API:

1. ends the streams of events still open, and starts no other session;
2. asks the running session to stop: its agents refuse to go on, its run ends by itself, and the session is written `interrupted`;
3. waits for that up to 10 seconds;
4. closes its connections to the database, its modules and its server, and exits on that signal.

The sessions that were waiting stay `queued`, and run when the API is back. The API withdraws its beats when it stops, so that the next API to start takes them over at once.

When the session did not end in time (an installation or the tests were under way), the API logs it and exits all the same. The session stays `running` in the database until a process that hosts sessions interrupts it (the API when it starts again, or an `oqas --brief`), or someone asks for its interruption. The same goes for the session of an API that was killed without a signal it can handle, once its silence lasted 15 seconds.

An interrupted session is not resumed: ask for it again. What its run wrote in the test repository stays there: the branch of the design and its commits, the cards, the traces.

## Development

NestJS relies on legacy TypeScript decorators and on the metadata the compiler emits for them, which Node cannot strip from a `.ts` file. So, unlike the other packages, this one is compiled to `dist/` before it runs, and its tests run on the compiled files. Coverage is mapped back to `src/` through the source maps.

The packages of the workspace it imports, `@open-qa-stack/engine` and `@open-qa-stack/store` among them, hold no decorator: Node runs them from their sources.

The tests that go through a database are written once and run on both, a SQLite file and a real PostgreSQL server; see [the database](../contributing/database.md#tests). The tests that run a session do so in a test repository made for them, with a model server that answers as scripted and doubles of npm and Playwright: no test calls a model.

Under that source mapping, a line before the first or after the last statement that emits code counts as uncovered. In a module that holds code, put the value imports first, and move a type declared alone at the top or at the bottom of a module to its own file.
