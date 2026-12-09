# Documentation

**English** · [Français](../fr/README.md)

Everything about Open QA Stack, from your first test to the inside of the engine. New here? Read the first three pages in order.

## Discover

- [Why Open QA Stack](why-open-qa-stack.md) — what it does that a coding agent, an intent-based platform or tests written by hand do not.
- [Inside a session](how-it-works.md) — every step, every agent, and what people decide.
- [Get started](getting-started.md) — from an empty folder to Playwright tests on a branch.

## Use

- [The `oqas` command](use/command.md) — every command and option, the conversation, the exit codes.
- [The configuration](use/configuration.md) — every key of `oqas.json`, with [its schema](../../packages/domain/schema/oqas.schema.json).
- [The test charter](use/test-charter.md) — the rules every generated test follows, and how to tune them.

## The agents

- [How tests are designed](agents/designer.md) — the plan, the writing, the reviews, and [every refusal of the harness](agents/designer.md#refusals).
- [How an application is mapped](agents/cartographer.md) — and what comes out: [the knowledge base](agents/knowledge-base.md), [source cards](agents/source-card.md), [source manifests](agents/source-manifest.md).
- The tools they call: [the browser](agents/browser-tools.md), [the APIs](agents/api-tools.md), [the knowledge sources](agents/knowledge-tools.md).

## The API of an instance

[Overview](api/README.md) · [Running it](api/running.md) · [Sessions](api/sessions.md) · [Configuration](api/configuration.md) · [Knowledge](api/knowledge.md) · [Tests](api/tests.md) · [Executions](api/executions.md) · [Defects](api/defects.md) · [Campaigns](api/campaigns.md) · [Schedules](api/schedules.md) · [Blocks](api/blocks.md) · [Memory](api/memory.md) · [Browsers](api/browsers.md) · [Database](api/database.md)

## Contribute

- [The contributor guide](contributing/README.md) — set up, check a change, conventions.
- [Writing the docs](contributing/writing-docs.md) — where a page goes and how it reads, in both languages.
- Inside the code: [the engine](contributing/engine.md), [the console](contributing/console.md), [the database](contributing/database.md), [the agent runtime](contributing/agent-runtime.md), [running the tests](contributing/pinned-run.md), [the recording format](contributing/recording-format.md).
- The packages: [domain](contributing/packages/domain/README.md), [engine](contributing/packages/engine/README.md), [agents](contributing/packages/agents/README.md), [harness](contributing/packages/harness/README.md), [tools](contributing/packages/tools/README.md), [store](contributing/packages/store/README.md), [ui](contributing/packages/ui/README.md), [testing](contributing/packages/testing/README.md), [check](contributing/packages/check/README.md), [cli](contributing/packages/cli/README.md).
