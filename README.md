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
  <a href="docs/en/contributing/README.md">Contributing</a>
</p>

---

## Why

A coding agent writes tests fast, but it is the only judge of its work: guessed locators, weakened assertions, duplicates. An intent-based platform keeps a model in every run. **Open QA Stack has agents write plain Playwright once, a harness check it on evidence, and people decide.**

<p align="center">
  <img src="docs/assets/three-roads.svg" width="100%" alt="A comparison of a coding agent with a browser, an intent-based platform, tests written by hand and Open QA Stack on seven points: fast to write, checked on evidence before a test is kept, runs in your pipeline with no model, no regression hidden by self-healing, no duplicates and no data left behind, tests you own, and why each test exists kept. Only Open QA Stack has all seven.">
</p>

[The whole comparison](docs/en/why-open-qa-stack.md)

## How it works

<p align="center">
  <img src="docs/assets/how-it-works.svg" width="100%" alt="How Open QA Stack works: what you know of your applications and your request feed a loop of agents — plan, write, run, review — that turns once for each level of the test pyramid: smoke, functional, business, cross-application, end-to-end, visual. A harness at the centre of the loop accepts on evidence and refuses the rest. The loop gives a Playwright project you own: tests, page objects and a verdict per test.">
</p>

One loop of specialised agents per level of your test pyramid. A harness refuses whatever was not really seen in your application. [Inside a session](docs/en/how-it-works.md)

## Watch the agents work

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/console-session.png">
    <img src="docs/assets/console-session.gif" width="100%" alt="The console of Open QA Stack following a session live: you type what to test, the agents prepare, the planner proposes a scenario, two reviewers check it, and the writer keeps a passing Playwright test.">
  </picture>
</p>

Live, in your browser or your terminal: what each agent does, every refusal and its reason. Speak to them, pause them, stop them.

## What you get

- **Proof behind every test**: run before it is kept, with a verdict.
- **No duplicates**: what is already tested is set aside, with the reason.
- **Clean data**: a test that writes puts things back, even when it fails.
- **Tests you own**: a standard Playwright project in your git, no lock-in.
- **Your team decides**: every run is a branch to review; nothing is pushed.
- **Open source**: Apache-2.0, on your machine, with the model you bring.

## Try it

```sh
git clone https://github.com/open-qa-stack/test-management.git && cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
alias oqas="node $PWD/apps/cli/src/main.ts --repository <your test folder>"
oqas                     # set up the project, then ask for tests, in your words
```

[Get started](docs/en/getting-started.md) · [Documentation](docs/en/README.md) · [Contributing](docs/en/contributing/README.md)

## License

[Apache-2.0](LICENSE). Copyright 2026 Quentin Joly and the Open QA Stack contributors.
