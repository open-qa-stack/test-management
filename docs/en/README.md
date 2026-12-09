# Documentation

**English** · [Français](../fr/README.md)

Start with the first section, also [in French](../fr/README.md#documentation). The others are reference, in English: read the one you need.

## Discover

- [Why Open QA Stack](why-open-qa-stack.md) — what it does that a coding agent with a browser, an intent-based platform or tests written by hand do not, and when another road fits better.
- [Inside a session](how-it-works.md) — every step, every agent and what people decide.
- [Get started](getting-started.md) — from an empty folder to Playwright tests on a branch.

## Use

- [The `oqas` command](../../apps/cli/docs/oqas-command.md) — every command and option, the conversation, the JSON output, the exit codes.
- [The configuration](../../packages/domain/docs/configuration.md) — every key of `oqas.json`; [its schema](../../packages/domain/schema/oqas.schema.json) is the reference.
- [The console](../../apps/web/README.md) — the web application that follows the agents and holds the reviews, defects, campaigns and memory.
- [Running an instance](../../apps/api/docs/running.md) — a server that stays, shared by a team, on SQLite or PostgreSQL.

## What the agents do, and what the harness checks

- [How the tests are designed](../../packages/agents/docs/designer.md) — the plan, the writing of each test, the reviews, and [every refusal of the harness](../../packages/agents/docs/designer.md#refusals).
- [The test charter](../../packages/harness/docs/test-charter.md) — the rules every generated test is held to, and how to tune them.
- [How an application is mapped](../../packages/agents/docs/cartographer.md) — and what it gives: [the knowledge base](../../packages/domain/docs/knowledge-base.md), [source cards](../../packages/domain/docs/source-card.md) and [source manifests](../../packages/domain/docs/source-manifest.md).
- The tools the agents call: [the browser](../../packages/tools/docs/browser-tools.md), [the APIs](../../packages/tools/docs/api-tools.md), [the knowledge sources](../../packages/tools/docs/knowledge-tools.md).
- [Running the tests](../../packages/harness/docs/pinned-run.md) — how a test is run with the Playwright version of your repository.

## The API of an instance

[Sessions](../../apps/api/docs/sessions.md) · [Configuration](../../apps/api/docs/configuration.md) · [Knowledge](../../apps/api/docs/knowledge.md) · [Tests](../../apps/api/docs/tests.md) · [Executions](../../apps/api/docs/executions.md) · [Defects](../../apps/api/docs/defects.md) · [Campaigns](../../apps/api/docs/campaigns.md) · [Schedules](../../apps/api/docs/schedules.md) · [Blocks](../../apps/api/docs/blocks.md) · [Memory](../../apps/api/docs/memory.md) · [Browsers](../../apps/api/docs/browsers.md) · [Database](../../apps/api/docs/database.md)

## Contribute

- [Contributing](../../CONTRIBUTING.md) — how to set up the workspace and check a change.
- [The engine](../../packages/engine/docs/engine.md) — the application core, written once for the command, the console and the API.
- [The agent runtime](../../packages/harness/docs/agent-runtime.md) and [the recording format](../../packages/harness/docs/recording-format.md) — how the harness talks to a model, and replays it in tests.
- [The database](../../packages/store/docs/database.md) — one schema, two databases.
- The packages: [domain](../../packages/domain/README.md), [engine](../../packages/engine/README.md), [agents](../../packages/agents/README.md), [harness](../../packages/harness/README.md), [tools](../../packages/tools/README.md), [store](../../packages/store/README.md), [ui](../../packages/ui/README.md), [testing](../../packages/testing/README.md), [check](../../packages/check/README.md); the applications: [cli](../../apps/cli/README.md), [api](../../apps/api/README.md), [web](../../apps/web/README.md).
