<h1 align="center">Open QA Stack</h1>

<p align="center"><strong>English</strong> · <a href="docs/fr/README.md">Français</a></p>

<p align="center"><strong>Test campaigns for Playwright, drafted by agents and decided by people.</strong></p>

<p align="center">
  The open source QA suite that turns what you know of your applications into end-to-end tests you can trust.<br>
  Agents do the work. A harness holds them to the evidence. Your team keeps the decision.
</p>

<p align="center">
  <a href="https://github.com/open-qa-stack/test-management/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/open-qa-stack/test-management/ci.yml?branch=main&label=ci&style=flat-square"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-2458d6?style=flat-square"></a>
  <a href="https://playwright.dev"><img alt="Built on Playwright" src="https://img.shields.io/badge/built%20on-Playwright-2458d6?style=flat-square"></a>
</p>

<p align="center">
  <a href="docs/en/getting-started.md">Get started</a> ·
  <a href="docs/en/why-open-qa-stack.md">Why Open QA Stack</a> ·
  <a href="docs/en/README.md">Documentation</a> ·
  <a href="packages/domain/docs/configuration.md">Configuration</a> ·
  <a href="apps/cli/docs/oqas-command.md">The command</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

## Testing is the bottleneck. Agents alone do not fix it.

Software ships faster than it can be tested. Automated end-to-end tests are slow to write, costly to maintain, and the first thing a team drops under pressure.

An AI agent writes tests in minutes — tests that pass. Locators it guessed, assertions weakened until they held, the same journey five times under five names. A suite nobody can vouch for is a risk, not an asset.

An intent-based platform keeps a model in the loop at every run: each run costs tokens, two runs may not do the same thing, a step that heals itself can hide a regression, and the tests live in its format.

**Open QA Stack gives you the speed of agents with the rigour of a QA team.** Agents write the code once, a harness checks it against what was really seen, people decide — and what runs in your pipeline is plain Playwright, with no model.

| | Coding agent with a browser | Intent-based platform | **Open QA Stack** |
|---|---|---|---|
| Checked before a test is kept | by the agent itself | by the platform | **by a harness, on evidence, then a person** |
| What runs in your pipeline | Playwright | the platform, with a model | **Playwright, with no model** |
| Duplicates, data left behind | common | common | **set aside, cleaned up, tracked** |
| A regression hidden by healing | no | possible | **no: a repair is reviewed** |
| Tests you own and can leave with | yes | no | **yes** |

The whole comparison, and when another road fits better: [Why Open QA Stack](docs/en/why-open-qa-stack.md).

## How it works

<p align="center">
  <img src="docs/assets/how-it-works.svg" width="100%" alt="How Open QA Stack works: what you know of your applications and your request feed a loop of agents — plan, write, run, review — that turns once for each level of the test pyramid: smoke, functional, business, cross-application, end-to-end, visual. A harness at the centre of the loop accepts on evidence and refuses the rest. The loop gives a Playwright project you own: tests, page objects and a verdict per test.">
</p>

Specialised agents work in turn, level by level: smoke, functional and business by default, cross-application and end-to-end when you ask for them, then visual. Each level builds on the tests of the one before. At every step a harness checks what the agents submit against what was really seen in your application — and refuses the rest.

## The whole flow

<p align="center">
  <img src="docs/assets/whole-flow.svg" width="100%" alt="The whole flow of Open QA Stack: what you know of your applications, your request and the memory of the agents go in. Agents map each source once. Then, level by level — smoke, functional, business, cross-application, end-to-end, visual — a planner explores the application, a plan reviewer sets aside what is already tested, a writer writes and runs each Playwright test, and two reviewers check it, inside a harness that accepts on evidence. The result is a Playwright project in your repository, on a branch. People review each test, report defects and run campaigns; a correction goes back to the writer and can become an instruction in the memory.">
</p>

First, agents map what you know: each source once, kept until it changes, grouped by business domain. Then, for each level, a planner explores your application and proposes scenarios, a reviewer sets aside what is already tested, a writer writes each Playwright test and runs it, and two more reviewers check it against its plan and for code quality.

Then your team decides. Each test waits for review: validate it, set it aside, or ask for a correction, which the writer makes. A correction can be kept as an instruction the agents read before every task.

Every step, every agent and every rule of the harness: [Inside a session](docs/en/how-it-works.md).

## Watch the agents work

<p align="center">
  <img src="docs/assets/console-session.png" width="100%" alt="The console of Open QA Stack following a session live: the planner, a line per action with its duration, two refusals of the harness, one with its code, and under the thread the field to speak to the agents.">
</p>

The console shows the agents at work, live: what each of them thinks, what it tells the others, what it does, and every time the harness says no — with the reason. Nothing in it is sample data: it follows the sessions of your test repository event by event, a session can be spoken to, paused, stopped or told to skip a step from it, and one that ended can be replayed step by step. `oqas --ui` is all it takes to open it. Beside the agents, the console holds the discovery of your domains, a browser you drive and record, the tests to review, your tests and the blocks they compose, their executions, campaigns and schedules, the defects, the memory of the agents, and your applications with what is known of them.

## What you get

- **Coverage that follows your test pyramid.** From "the application answers" to journeys across several applications and visual regression — each level planned by an agent that does only that.
- **Proof behind every test.** A locator comes from a screen that was opened, an expected value from a source that returned it. Every test is run before it is kept, and you get a verdict per test.
- **No duplicates, no noise.** A scenario that verifies what an existing test already verifies is set aside, with the reason. Your suite grows with what is new.
- **Tests you own.** A standard Playwright project in your own git repository: page objects, fixtures, tags by level and by domain. It runs without Open QA Stack. No lock-in.
- **Safe on your environments.** It runs on your machine, against your test environment. A test that changes existing data puts it back, even when it fails. Nothing is pushed: every run is a branch your team reviews.
- **Your rules.** Your pyramid, your architecture, your test charter. Open source, under Apache-2.0.

## People decide

Nothing an agent produces is taken on trust, and nothing is thrown away. A scenario set aside, a test that fails, a request your application does not allow: each is kept with who decided, why and when. Your team reads a branch, a plan and a verdict — and merges, or does not.

## Try it

```sh
git clone https://github.com/open-qa-stack/test-management.git && cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
alias oqas="node $PWD/apps/cli/src/main.ts --repository <your test folder>"
oqas                                                     # set up the project, then ask for tests, in your words
```

`oqas` sets the project up step by step, in plain words — your applications, what the agents may read, the model and its key, typed unseen — and makes a Playwright project of the folder. Then you type what you want tested — `search a customer and open their profile` — and watch the agents work. Open QA Stack is run from a clone of this repository, against a test environment, with a model you bring. [Get started](docs/en/getting-started.md) takes you from an empty folder to tests on a branch.

To watch the agents in a browser, build the console once with `pnpm build`, run `oqas --ui` and open the address it prints: [the console](apps/web/README.md), served by the command itself, with no database to install and no server to start. An instance to share is a server that stays, and can keep its database on a PostgreSQL server.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. `pnpm check` tells whether a commit can be delivered: type check, lint, format, build, coverage directives, secrets, tests at full coverage, and the tests of the lint rules. Contributions are accepted under the [contributor license agreement](CLA.md): you keep your copyright, the project keeps one legal basis.

## License

Open QA Stack is licensed under the [Apache License, Version 2.0](LICENSE) (`Apache-2.0`).

Copyright 2026 Quentin Joly and the Open QA Stack contributors.
