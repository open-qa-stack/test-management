# Getting started

**English** · [Français](../fr/getting-started.md)

This page takes you from an empty folder to Playwright tests on a branch, on your own machine. You never write a configuration by hand: Open QA Stack asks you what it needs, step by step.

<p align="center">
  <img src="../assets/getting-started.svg" width="100%" alt="Four steps: clone and install Open QA Stack; run oqas, which sets your project up step by step; ask for tests in your words and watch the agents work; review the branch and merge it, or not.">
</p>

## Install

You run Open QA Stack from a clone of this repository. You need the Node.js version named in `.nvmrc`, and [pnpm](https://pnpm.io).

```sh
git clone https://github.com/open-qa-stack/test-management.git
cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
```

## Set up your project

Your tests live in a folder of their own, which becomes a git repository. An empty folder is fine. Start Open QA Stack there, in a terminal or in your browser:

```sh
alias oqas="node <clone>/apps/cli/src/main.ts --repository <test folder>"
oqas            # in a terminal
oqas --ui       # or in the browser, once the console is built: pnpm --dir <clone> build
```

Either way, it sets the project up step by step, in plain words. It asks for:

- **your applications** and their addresses;
- **what the agents may read**: the contract of an API, the source code, a database, documents. Each one is tested as you add it;
- **the model**, and its key, which you type without it being shown.

Then it turns the folder into a Playwright project. If the folder was not a git repository yet, it becomes one, with a first commit. The configuration is kept in the project's database, `.oqas/oqas.db`. The keys and connection strings you type stay on your machine, out of the repository.

Install the Playwright project once:

```sh
cd <test folder> && npm install
```

### Changing the configuration later

- **In the console**: the applications, the knowledge and the settings each have their own screen.
- **In the terminal**: with `oqas config`.
- **In a pipeline**: `oqas config export` writes the configuration to `oqas.json`, a copy you may commit. A pipeline loads it with `oqas config import`. For a complete example, see [`packages/domain/examples/lakeside-mutual/oqas.json`](../../packages/domain/examples/lakeside-mutual/oqas.json).

## Ask for tests

Run `oqas`:

```sh
oqas
```

It opens a conversation in your terminal. Type what to test, for example `search a customer and open their profile`, and press Enter.

The agents then work in front of you. You see each phase, what each agent does, every refusal of the harness (the layer that checks the agents' work), and finally the verdict of each test. While they work:

- what you type is passed on to them;
- `/stop` stops them;
- `/help` lists the rest. [The command](use/command.md#the-conversation) has the full story.

The tests are written on a new local branch of the test repository. Nothing is pushed: you read the branch, and you decide whether to merge it.

### From a script or a pipeline

A script, or a pipeline job, can ask the same thing without a terminal and read the output line by line:

```sh
oqas --brief "search a customer and open their profile" --follow
```

### Following a session from another terminal

Each request is a **session**. It is kept, with its thread, in a file in the state folder of your test repository, `.oqas/oqas.db`. While a session runs, another terminal can list the sessions, follow one, tell its agents they took a wrong direction, or stop it:

```sh
oqas sessions
oqas attach 9f3a1c2b --follow          # the end of the identifier is enough
oqas say 9f3a1c2b "Search by last name only: the first name is not indexed."
oqas stop 9f3a1c2b
```

## Watch the agents work

The command line needs nothing more. If you would rather watch the agents in a browser, and ask for tests from there, serve the console of your test repository. You can also type `/ui` in the conversation, which serves it from there.

```sh
pnpm --dir <clone> build      # once: builds the console
oqas --ui
```

Open the address it prints, `http://127.0.0.1:6727`, and write what to test.

There is no database to install and no separate server to start. The command serves the console itself, on the same file the other commands use: `.oqas/oqas.db` in the state folder of your test repository. So the console shows the sessions you opened from a terminal, and a terminal shows the ones opened from the console.

### What you see in the console

- Your request becomes a session. The command runs it in your test repository, as `oqas --brief` does.
- Its thread fills up while the agents work: what each of them thinks, does and hands in, and every refusal of the harness.
- A message written under the thread reaches the agent at work.
- You can stop a session from its bar.
- The tests are written on a new local branch, as with the command line, and nothing is pushed.
- Ctrl-C stops the console.

### One session at a time

The console runs the sessions opened through it one at a time: the next one waits its turn. A session opened with `oqas --brief` runs in its own terminal. Run one at a time on a given test repository.

The console listens on your machine alone, and asks nobody who they are. [The command](use/command.md#the-console) says what it serves, on which port, and how it stops.

### From a container image

The repository builds the same console into one image. It is based on the official Playwright image, at the version the workspace pins, and runs the tests of the repository you give it. No image is published yet: build it from the clone, then start it on your test repository.

```sh
docker build -t test-management <clone>
docker run --rm -p 127.0.0.1:6727:6727 -v "$PWD:/repository" test-management
```

The console is at `http://127.0.0.1:6727`.

- Inside the container, the console listens beyond the machine, so that the port can be published. Publish it on this machine alone, as above, since the console asks nobody who they are.
- The state of the instance stays in `.oqas` in the mounted folder. The keys you type stay there too, never in the image.
- The image also takes the arguments of `oqas`. This opens the conversation: `docker run --rm -it -v "$PWD:/repository" test-management --repository /repository`.

### Shared by several people

An instance that several people share is a long-running server: [the API](api/running.md). It serves the same console and can keep its database on a PostgreSQL server; [the database](contributing/database.md#one-schema-two-databases) says how.

## What the repository holds afterwards

A Playwright project, as a team would have set it up by hand. It runs without Open QA Stack:

```
<test folder>/
  playwright.config.ts  global-setup.ts  package.json  tsconfig.json  README.md
  apps/
    shared/
      fixtures.ts                      the test and the expect every test imports
    customer-management/
      pages/                           one page object per screen
        home.page.ts
        index.ts
      tests/
        customers/                     a folder per domain
          customer-search/             then one per functionality
            search-customer.spec.ts
```

Every test carries tags that say what it is:

- its level in the test pyramid;
- its domain;
- its functionality;
- the applications it acts on;
- whether it only reads the environment's data or writes some.

Use them to select tests: `npm run test:smoke`, `npm run test:read-only`, or `npx playwright test --grep @domain-<domain>`.

## Going further

- [The command](use/command.md): every command and option, what each step does, the JSON output, the exit codes.
- [The configuration](use/configuration.md): every key of the configuration, as `oqas.json` writes it. [Its schema](../../packages/domain/schema/oqas.schema.json) is the reference.
- [The test charter](use/test-charter.md): the rules every generated test is held to.
- [How the tests are designed](agents/designer.md): the agents, what the harness checks, what it refuses.
- [All the documentation](README.md), organised by what you want to do.
