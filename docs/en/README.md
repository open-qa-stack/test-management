# Documentation

**English** · [Français](../fr/README.md)

Start with the first section, also [in French](../fr/README.md#documentation). The others are reference, in English: read the one you need.

## Discover

- [Why Open QA Stack](why-open-qa-stack.md) — what it does that a coding agent with a browser, an intent-based platform or tests written by hand do not, and when another road fits better.
- [Inside a session](how-it-works.md) — every step, every agent and what people decide.
- [Get started](getting-started.md) — from an empty folder to Playwright tests on a branch.

## Use

- [The `oqas` command](use/command.md) — every command and option, the conversation, the JSON output, the exit codes.
- [The configuration](use/configuration.md) — every key of `oqas.json`; [its schema](../../packages/domain/schema/oqas.schema.json) is the reference.
- [The console](contributing/console.md) — the web application that follows the agents and holds the reviews, defects, campaigns and memory.
- [Running an instance](api/running.md) — a server that stays, shared by a team, on SQLite or PostgreSQL.

## What the agents do, and what the harness checks

- [How the tests are designed](agents/designer.md) — the plan, the writing of each test, the reviews, and [every refusal of the harness](agents/designer.md#refusals).
- [The test charter](use/test-charter.md) — the rules every generated test is held to, and how to tune them.
- [How an application is mapped](agents/cartographer.md) — and what it gives: [the knowledge base](agents/knowledge-base.md), [source cards](agents/source-card.md) and [source manifests](agents/source-manifest.md).
- The tools the agents call: [the browser](agents/browser-tools.md), [the APIs](agents/api-tools.md), [the knowledge sources](agents/knowledge-tools.md).
- [Running the tests](contributing/pinned-run.md) — how a test is run with the Playwright version of your repository.

## The API of an instance

[Sessions](api/sessions.md) · [Configuration](api/configuration.md) · [Knowledge](api/knowledge.md) · [Tests](api/tests.md) · [Executions](api/executions.md) · [Defects](api/defects.md) · [Campaigns](api/campaigns.md) · [Schedules](api/schedules.md) · [Blocks](api/blocks.md) · [Memory](api/memory.md) · [Browsers](api/browsers.md) · [Database](api/database.md)

## Contribute

- [Contributing](contributing/README.md) — how to set up the workspace and check a change.
- [The engine](contributing/engine.md) — the application core, written once for the command, the console and the API.
- [The agent runtime](contributing/agent-runtime.md) and [the recording format](contributing/recording-format.md) — how the harness talks to a model, and replays it in tests.
- [The database](contributing/database.md) — one schema, two databases.
- The packages: [domain](contributing/packages/domain/README.md), [engine](contributing/packages/engine/README.md), [agents](contributing/packages/agents/README.md), [harness](contributing/packages/harness/README.md), [tools](contributing/packages/tools/README.md), [store](contributing/packages/store/README.md), [ui](contributing/packages/ui/README.md), [testing](contributing/packages/testing/README.md), [check](contributing/packages/check/README.md); the applications: [cli](contributing/packages/cli/README.md), [api](api/README.md), [web](contributing/console.md).
