# The API

**English** · [Français](../../fr/api/README.md)

`@open-qa-stack/api` is the back end of an instance, and the one process of it that keeps running. It puts the [operations on sessions](../contributing/engine.md#the-operations-on-sessions) of `@open-qa-stack/engine` into HTTP, so the console, or any client of yours, can ask the agents for work, follow them live and read what they produced.

Everything it serves is under `/api`. For example, to check that it is up:

```http
GET /api/health
```

```json
{ "status": "ok" }
```

## What it serves

It is a NestJS application on the Fastify adapter. Each area has its own page:

| What | Page |
|---|---|
| The project and the sessions of the agents, with the events of each session as a stream. It takes the sessions and the messages a person sends, and runs the sessions in the test repository it is given. | [Sessions](sessions.md) |
| The configuration of the instance, which it keeps in step with the `oqas.json` of that repository. | [Configuration](configuration.md) |
| The documents uploaded to its knowledge sources. | [Knowledge](knowledge.md) |
| The tests of the test repository, read from their files into its database. | [Tests](tests.md) |
| The review of the tests the agents wrote. | [Tests](tests.md#the-review-of-the-tests-the-agents-wrote) |
| The blocks the tests compose, kept the same way. | [Blocks](blocks.md) |
| The executions of those tests, with what came of each, and the launches that run them again as they are. | [Executions](executions.md) |
| The campaigns: a set of tests chosen one by one, and what came of each. | [Campaigns](campaigns.md) |
| The schedules that launch tests by themselves at a time of the day. | [Schedules](schedules.md) |
| The defects reported from tests that failed. | [Defects](defects.md) |
| The browsers of the instance a person drives from the console, and the navigations recorded on them. | [Browsers](browsers.md) |
| The memory of the agents: the lessons the people of the project give them, and what the agents noted. | [Memory](memory.md) |
| Its health and its readiness. | [Running the API](running.md#health) |

Beside these routes, it also serves the built console, when it is given one.

## Starting it

Its entry point, `startApi`, starts it from settings alone. Two callers give those settings:

- its own program, from the variables of its environment;
- `oqas --ui`, from the arguments of the command.

See [running the API](running.md).

## Where it keeps its state

The API keeps its state in one database: a SQLite file in the test repository, unless it is given the URL of another. It reaches it through `@open-qa-stack/store`.

The `oqas` command reaches the same database, so each one shows the sessions the other started. See [running the API](running.md) and [the database](../contributing/database.md).
